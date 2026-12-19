import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import {
  createPayload,
  publicContent,
  type ListingContent,
  type PublicationProfile,
} from "./publication";
export * from "./publication";

const id = z
  .union([z.string().regex(/^[1-9]\d{0,18}$/), z.int().positive()])
  .transform(String);
const rawDetails = new WeakMap<object, string>();
export function rawDetail(value: object) {
  return rawDetails.get(value) ?? JSON.stringify(value);
}
export function safePlatformMessage(value: unknown, secrets: string[] = []) {
  if (
    typeof value !== "string" ||
    secrets.some((k) => k && value.includes(k)) ||
    /https?:|token|secret|sign=|appid|password|@/i.test(value)
  )
    return "";
  return value
    .replace(/\d{7,}/g, "***")
    .replace(/[\r\n]/g, " ")
    .slice(0, 180);
}
const shop = z.looseObject({
  authorize_expires: z.int().nullish(),
  user_identity: z.string().nullish(),
  user_nick: z.string().nullish(),
  service_support: z.string().nullish(),
  is_deposit_enough: z.boolean().nullish(),
  is_pro: z.boolean().nullish(),
  is_trial: z.boolean().nullish(),
  valid_end_time: z.int().nullish(),
  item_biz_types: z.string().nullish(),
  authorize_id: id,
  user_name: z.string(),
  shop_name: z.string().nullish(),
  is_valid: z.boolean(),
});
const product = z.object({
  spec_type: z.int().nullish(),
  district_id: z.int().nullish(),
  product_id: id,
  title: z.string(),
  product_status: z.int(),
  price: z.int().nonnegative(),
  stock: z.int(),
  update_time: z.int(),
});
const listing = z.object({
  status: z.int().nullish(),
  white_images: z.string().nullish(),
  service_support: z.string().nullish(),
  express_way: z.int().nullish(),
  is_self_pickup: z.boolean().nullish(),
  province: z.int().nullable().optional(),
  city: z.int().nullable().optional(),
  district: z.int().nullable().optional(),
  user_name: z.string(),
  item_id: z.union([id, z.literal(0), z.literal("0")]).nullish(),
  title: z.string().nullish(),
  content: z.string().nullish(),
  images: z
    .array(
      z
        .string()
        .transform((image) =>
          image.replace(
            /^http:\/\/(img|gw)\.alicdn\.com\//i,
            "https://$1.alicdn.com/",
          ),
        ),
    )
    .nullish(),
});
const detail = product.extend({
  original_price: z.int().nullish(),
  sold: z.int().nullish(),
  outer_id: z.string().nullish(),
  detail_images: z
    .array(z.object({ src: z.string(), width: z.int(), height: z.int() }))
    .nullish(),
  online_time: z.int().nullish(),
  offline_time: z.int().nullish(),
  sold_time: z.int().nullish(),
  create_time: z.int().nullish(),
  specify_publish_time: z.string().nullish(),
  sku_items: z.array(z.unknown()).nullish(),
  item_biz_type: z.int().nullish(),
  sp_biz_type: z.int().nullish(),
  channel_cat_id: z.string().nullish(),
  channel_pv: z.unknown().optional(),
  express_fee: z.int().nullish(),
  stuff_status: z.int().nullish(),
  publish_shop: z.array(listing).nullish(),
  publish_status: z.int().nullish(),
});
const writeResult = z.object({ product_id: id, product_status: z.int() });
function productBody(productId: string, fields: Record<string, unknown> = {}) {
  // The wire format requires integer IDs, even above Number.MAX_SAFE_INTEGER.
  return JSON.stringify({ product_id: id.parse(productId), ...fields }).replace(
    /^\{"product_id":"(\d+)"/,
    '{"product_id":$1',
  );
}
const page = z.object({
  list: z.array(product.extend({ source: z.int() })).nullish(),
  count: z.int().nonnegative(),
});
export type ProductDetail = z.infer<typeof detail>;

export class XianyuError extends Error {
  readonly code = "XIANYU_ERROR";
  constructor(
    message: string,
    readonly status = 502,
    readonly rejected = false,
  ) {
    super(message);
  }
}

export function configuredXianyuClient(
  before?: (path: string) => Promise<void>,
) {
  const url = process.env.DATABASE_URL;
  if (url && URL.canParse(url) && new URL(url).pathname.endsWith("_mock"))
    throw new XianyuError("测试库禁止访问真实闲鱼接口", 403);
  return createXianyuClient(
    process.env.APP_KEY,
    process.env.APP_SECRET,
    fetch,
    before,
    process.env.XIANYU_NOTIFY_URL?.trim() || undefined,
  );
}
export function verifyNotification(
  query: URLSearchParams,
  body: string,
  now = Math.floor(Date.now() / 1000),
) {
  const key = process.env.APP_KEY,
    secret = process.env.APP_SECRET;
  const time = query.get("timestamp") ?? "",
    signature = query.get("sign") ?? "";
  if (
    !key ||
    !secret ||
    query.get("appid") !== key ||
    !/^\d{10}$/.test(time) ||
    Math.abs(now - Number(time)) > 300 ||
    !/^[a-f0-9]{32}$/i.test(signature) ||
    !timingSafeEqual(
      Buffer.from(signature, "hex"),
      Buffer.from(sign(key, secret, time, body), "hex"),
    )
  )
    throw new XianyuError("推送验签失败", 401);
  const payload = z
    .object({
      product_id: id,
      modify_time: z.coerce.number().int().positive().optional(),
      task_type: z.int().optional(),
      task_result: z.int().optional(),
      err_code: z.string().nullish(),
      err_msg: z.string().nullish(),
      user_name: z.string().optional(),
      item_id: z.union([id, z.literal(0)]).nullish(),
      product_status: z.int().optional(),
      publish_status: z.int().optional(),
      seller_id: id.optional(),
      item_biz_type: z.int().optional(),
      price: z.int().optional(),
      stock: z.int().optional(),
      task_time: z.coerce.number().int().positive().optional(),
    })
    .parse(
      JSON.parse(body, (_k, v: unknown, c?: { source?: string }) =>
        typeof v === "number" && !Number.isSafeInteger(v) ? c?.source : v,
      ),
    );
  if (!payload.modify_time && !payload.task_time)
    throw new XianyuError("缺少事件时间", 400);
  return {
    id: createHash("sha256").update(body).digest("hex"),
    productId: payload.product_id,
    source: "push",
    metadata: {
      ...payload,
      err_msg: safePlatformMessage(payload.err_msg, [secret, key]),
      err_code: safePlatformMessage(payload.err_code, [secret, key]),
    },
  };
}

function md5(value: string) {
  return createHash("md5").update(value).digest("hex");
}
export function sign(
  appKey: string,
  secret: string,
  timestamp: string,
  body: string,
) {
  return md5([appKey, md5(body), timestamp, secret].join(","));
}

export function createXianyuClient(
  appKey: string | undefined,
  secret: string | undefined,
  send: typeof fetch = fetch,
  before?: (path: string) => Promise<void>,
  notify_url?: string,
) {
  if (
    notify_url &&
    !z.url({ protocol: /^https$/ }).safeParse(notify_url).success
  )
    throw new XianyuError("请配置 HTTPS 闲鱼回调地址", 503);
  if (!appKey || !secret)
    throw new XianyuError("请在管理后台配置闲鱼应用凭证", 503);
  async function request<T>(
    path: string,
    body: string,
    schema: z.ZodType<T>,
  ): Promise<T> {
    await before?.(path);
    const timestamp = String(Math.floor(Date.now() / 1000));
    const params = new URLSearchParams({
      appid: appKey!,
      timestamp,
      sign: sign(appKey!, secret!, timestamp, body),
    });
    let envelope;
    let bodyText = "";
    try {
      const response = await send(
        "https://open.goofish.pro/api/open/" + path + "?" + params,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.timeout(10000),
        },
      );
      if (!response.ok)
        throw new XianyuError("闲鱼请求失败（HTTP " + response.status + "）");
      // Node 24 exposes the original numeric token, including int64 IDs beyond JS precision.
      const raw: unknown = JSON.parse(
        (bodyText = await response.text()),
        (_key: string, value: unknown, context?: { source?: string }) =>
          typeof value === "number" &&
          Number.isInteger(value) &&
          !Number.isSafeInteger(value)
            ? context?.source
            : value,
      );
      envelope = z
        .object({
          code: z.int(),
          msg: z.unknown().optional(),
          data: z.unknown().optional(),
        })
        .parse(raw);
    } catch (error) {
      if (error instanceof XianyuError) throw error;
      throw new XianyuError("闲鱼连接失败或返回格式异常，请稍后重试");
    }
    if (envelope.code !== 0) {
      const msg = safePlatformMessage(envelope.msg, [appKey!, secret!]);
      throw new XianyuError(
        "闲鱼接口返回错误码 " + envelope.code + (msg ? " · " + msg : ""),
        502,
        true,
      );
    }
    const parsed = schema.safeParse(envelope.data);
    if (!parsed.success)
      throw new XianyuError(
        "闲鱼数据格式异常，字段 " + parsed.error.issues[0]?.path.join("."),
      );
    if (
      path === "product/detail" &&
      parsed.data &&
      typeof parsed.data === "object"
    ) {
      const exact = JSON.parse(
        bodyText,
        (_key, v: unknown, ctx?: { source?: string }) =>
          typeof v === "number" && ctx?.source
            ? (
                JSON as typeof JSON & { rawJSON: (s: string) => unknown }
              ).rawJSON(ctx.source)
            : v,
      );
      rawDetails.set(parsed.data, JSON.stringify(exact.data));
    }
    return parsed.data;
  }
  return {
    async create(
      input: ListingContent,
      profile: PublicationProfile,
      authorized?: z.infer<typeof shop>[],
    ) {
      const payload = createPayload(
        input,
        profile,
        authorized ?? (await this.shops()),
      );
      return request("product/create", JSON.stringify(payload), writeResult);
    },
    async editPrice(productId: string, priceCents: number) {
      const price = z.int().positive().max(9999999900).parse(priceCents);
      const result = await request(
        "product/edit",
        productBody(productId, { price, notify_url }),
        writeResult,
      );
      if (result.product_id !== productId)
        throw new XianyuError("闲鱼改价返回了不同的商品编号");
      return result;
    },
    async edit(productId: string, input: ListingContent, usernames: string[]) {
      const { price, ...content } = publicContent(input);
      const publish_shop = z
        .array(z.string().min(1))
        .min(1)
        .parse(usernames)
        .map((user_name) => ({ user_name, ...content }));
      const result = await request(
        "product/edit",
        productBody(productId, { price, publish_shop, notify_url }),
        writeResult,
      );
      if (result.product_id !== productId)
        throw new XianyuError("闲鱼编辑返回了不同的商品编号");
      return result;
    },
    async publish(
      productId: string,
      usernames: string[],
      specify_publish_time?: string,
    ) {
      const user_name = z.array(z.string().min(1)).length(1).parse(usernames);
      await request(
        "product/publish",
        productBody(productId, { user_name, notify_url, specify_publish_time }),
        z.unknown(),
      );
    },
    async patch(productId: string, fields: Record<string, unknown>) {
      const allowed = new Set([
        "price",
        "original_price",
        "stock",
        "outer_id",
        "item_biz_type",
        "sp_biz_type",
        "channel_cat_id",
        "channel_pv",
        "express_fee",
        "stuff_status",
        "detail_images",
        "publish_shop",
      ]);
      if (Object.keys(fields).some((k) => !allowed.has(k)))
        throw new XianyuError("不支持的商品字段", 400);
      const reply = await request(
        "product/edit",
        productBody(productId, { ...fields, notify_url }),
        writeResult,
      );
      if (reply.product_id !== productId)
        throw new XianyuError("闲鱼编辑返回商品编号不符");
      return reply;
    },
    async inventory(productId: string, stock: number) {
      return request(
        "product/edit/stock",
        productBody(productId, {
          stock: z.int().min(0).max(9999).parse(stock),
        }),
        z.unknown(),
      );
    },
    async categories(item_biz_type: number, sp_biz_type?: number) {
      return (
        await request(
          "product/category/list",
          JSON.stringify({ item_biz_type, sp_biz_type }),
          z.object({
            list: z.array(
              z.object({
                sp_biz_type: z.int(),
                sp_biz_name: z.string(),
                channel_cat_id: z.string(),
                channel_cat_name: z.string(),
              }),
            ),
          }),
        )
      ).list;
    },
    async properties(input: {
      item_biz_type: number;
      sp_biz_type: number;
      channel_cat_id: string;
      sub_property_id?: string;
    }) {
      return (
        await request(
          "product/pv/list",
          JSON.stringify(input),
          z.object({
            list: z.array(
              z.object({
                property_id: z.string(),
                property_name: z.string(),
                required: z.int(),
                items: z
                  .array(
                    z.object({
                      value_id: z.string(),
                      value_name: z.string(),
                      sub_property_id: z.string().nullish(),
                    }),
                  )
                  .nullish(),
              }),
            ),
          }),
        )
      ).list;
    },
    async deleteDraft(productId: string) {
      await request("product/delete", productBody(productId), z.unknown());
    },
    async downShelf(productId: string) {
      await request("product/downShelf", productBody(productId), z.unknown());
    },
    async shops() {
      const result = await request(
        "user/authorize/list",
        "{}",
        z.object({ list: z.array(shop).nullish() }),
      );
      return result.list ?? [];
    },
    async products(pageNo = 1, pageSize = 20, update_time?: [number, number]) {
      const range = z.int().min(1).max(100);
      const result = await request(
        "product/list",
        JSON.stringify({
          update_time,
          page_no: range.parse(pageNo),
          page_size: range.parse(pageSize),
        }),
        page,
      );
      return { ...result, list: result.list ?? [] };
    },
    async detail(
      productId: string,
      previous?: { title: string; price: number; stock: number },
    ) {
      const value = id.parse(productId);
      const result = await request(
        "product/detail",
        '{"product_id":' + value + "}",
        previous
          ? z.preprocess(
              (input) =>
                input &&
                typeof input === "object" &&
                "product_status" in input &&
                input.product_status === -1
                  ? { ...previous, ...input }
                  : input,
              detail,
            )
          : detail,
      );
      if (result.product_id !== value)
        throw new XianyuError("闲鱼商品编号与请求不符");
      return result;
    },
  };
}
