import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { mockTransport, mockProfile } from "./mock";
export { mockProfile };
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
const shop = z.object({
  authorize_id: id,
  user_name: z.string(),
  shop_name: z.string().nullish(),
  is_valid: z.boolean(),
});
const product = z.object({
  product_id: id,
  title: z.string(),
  product_status: z.int(),
  price: z.int().nonnegative(),
  stock: z.int(),
  update_time: z.int(),
});
const listing = z.object({
  province: z.unknown().optional(),
  city: z.unknown().optional(),
  district: z.unknown().optional(),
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
  item_biz_type: z.unknown().optional(),
  sp_biz_type: z.unknown().optional(),
  channel_cat_id: z.unknown().optional(),
  channel_pv: z.unknown().optional(),
  express_fee: z.unknown().optional(),
  stuff_status: z.unknown().optional(),
  publish_shop: z.array(listing).nullish(),
  publish_status: z.int().optional(),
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

export function mockEnabled() {
  const flag = process.env.XIANYU_MOCK?.trim();
  const url = process.env.DATABASE_URL;
  const db = url && URL.canParse(url) ? new URL(url) : undefined;
  const sandbox = db?.pathname.endsWith("_mock");
  if (!sandbox && (!flag || flag === "false")) return false;
  if (
    process.env.NODE_ENV === "production" ||
    !db ||
    !sandbox ||
    !["localhost", "127.0.0.1", "[::1]"].includes(db.hostname) ||
    (flag && flag !== "true")
  ) {
    throw new XianyuError(
      "模拟模式仅支持本机开发环境，数据库名须以 _mock 结尾，请检查 XIANYU_MOCK 和 DATABASE_URL",
      503,
    );
  }
  return true;
}

export function configuredXianyuClient(
  before?: (path: string) => Promise<void>,
) {
  if (!mockEnabled())
    return createXianyuClient(
      process.env.APP_KEY,
      process.env.APP_SECRET,
      fetch,
      before,
      process.env.XIANYU_NOTIFY_URL?.trim() || undefined,
    );
  return createXianyuClient("mock", "mock", localTransport());
}
function localTransport() {
  if (!mockEnabled()) throw new XianyuError("本地模拟未启用", 403);
  const local = globalThis as typeof globalThis & { wlqMock?: typeof fetch };
  local.wlqMock ??= mockTransport();
  return local.wlqMock;
}
export async function simulateAppEdit(input: {
  productId: string;
  title?: string;
  price?: number;
  status?: number;
}) {
  const send = localTransport();
  const response = await send("https://mock.invalid/simulate", {
    body: JSON.stringify({ ...input, product_id: input.productId }),
  });
  const { code, data } = await response.json();
  if (code !== 0) throw new XianyuError("本机模拟店铺中找不到商品", 404);
  const body = JSON.stringify({
    product_id: input.productId,
    modify_time: data.update_time,
  });
  const timestamp = String(Math.floor(Date.now() / 1000));
  return verifyNotification(
    new URLSearchParams({
      appid: "mock",
      timestamp,
      sign: sign("mock", "mock", timestamp, body),
    }),
    body,
  );
}

export function verifyNotification(
  query: URLSearchParams,
  body: string,
  now = Math.floor(Date.now() / 1000),
) {
  const local = mockEnabled();
  const key = local ? "mock" : process.env.APP_KEY,
    secret = local ? "mock" : process.env.APP_SECRET;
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
        await response.text(),
        (_key: string, value: unknown, context?: { source?: string }) =>
          typeof value === "number" &&
          Number.isInteger(value) &&
          !Number.isSafeInteger(value)
            ? context?.source
            : value,
      );
      envelope = z
        .object({ code: z.int(), data: z.unknown().optional() })
        .parse(raw);
    } catch (error) {
      if (error instanceof XianyuError) throw error;
      throw new XianyuError("闲鱼连接失败或返回格式异常，请稍后重试");
    }
    if (envelope.code !== 0)
      throw new XianyuError("闲鱼接口返回错误码 " + envelope.code, 502, true);
    const parsed = schema.safeParse(envelope.data);
    if (!parsed.success)
      throw new XianyuError(
        "闲鱼数据格式异常，字段 " + parsed.error.issues[0]?.path.join("."),
      );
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
      const price = z.int().positive().parse(priceCents);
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
    async publish(productId: string, usernames: string[]) {
      const user_name = z.array(z.string().min(1)).min(1).parse(usernames);
      await request(
        "product/publish",
        productBody(productId, { user_name, notify_url }),
        z.unknown(),
      );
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
    async detail(productId: string) {
      const value = id.parse(productId);
      const result = await request(
        "product/detail",
        '{"product_id":' + value + "}",
        detail,
      );
      if (result.product_id !== value)
        throw new XianyuError("闲鱼商品编号与请求不符");
      return result;
    },
  };
}
