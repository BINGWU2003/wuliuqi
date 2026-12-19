import { randomUUID, createHash } from "node:crypto";
import {
  Prisma,
  type XianyuProduct,
  type XianyuSync,
  type XianyuTask,
} from "@prisma/client";
import { prisma } from "@wuliuqi/db";
import {
  ACCOUNT_STATUS,
  DEFAULT_GAME_KEY,
  XIANYU_REMOTE_STATUS,
  XIANYU_SYNC_STATE,
} from "@wuliuqi/types";
import type {
  AccountAttributes,
  AccountWritableStatus,
  AdminAccount,
  GameKey,
} from "@wuliuqi/types";
import type {
  AdminAccountCreateInput,
  AdminAccountSellInput,
  AdminAccountUpdateInput,
} from "@wuliuqi/validators";
import {
  createXianyuClient,
  profileFromDetail,
  publicationProfile,
  templateDraft,
  publicContent,
  XianyuError,
  rawDetail,
  type ProductDetail,
} from "@wuliuqi/xianyu";
import {
  assertOptionalEmailForWrite,
  DomainError,
  listAttributeDefinitionsForGame,
  listAttributeDefinitionsForUpdate,
  nextCodmSerial,
  normalizeAccountAttributesForWrite,
  syncEmailBindStatusFromProducts,
} from "./admin";
import { configuredXianyuClient } from "./gateway";
import {
  alertInbox,
  unreadAlerts,
  extractRecoverableFields,
  productSnapshot,
  record,
} from "./history";
import {
  canDeleteRemoteDraft,
  normalizeAccountAttributes,
  normalizeImages,
  serializeAdminProduct,
} from "./serializers";

export type Gateway = ReturnType<typeof createXianyuClient>;
type AuthorizedShop = Awaited<ReturnType<Gateway["shops"]>>[number];
type Tx = Prisma.TransactionClient;

const CODM_GAME_KEY: GameKey = DEFAULT_GAME_KEY;
const VERIFY_TIMEOUT_MS = 120_000;
const TX_OPTIONS = { maxWait: 10_000, timeout: 30_000 } as const;

export const xianyuWriteEnabled = () =>
  process.env.XIANYU_WRITE_ENABLED === "true";

async function upsertAlert(
  tx: Pick<Tx, "xianyuAlert">,
  key: string,
  data: { productId?: string | null; localId?: bigint | null; message: string },
) {
  const existing = await tx.xianyuAlert.findUnique({ where: { key } });
  if (
    existing &&
    existing.message === data.message &&
    existing.productId === (data.productId ?? null) &&
    existing.localId === (data.localId ?? null)
  ) {
    return;
  }
  await tx.xianyuAlert.upsert({
    where: { key },
    create: {
      key,
      productId: data.productId ?? null,
      localId: data.localId ?? null,
      message: data.message,
    },
    update: {
      productId: data.productId ?? null,
      localId: data.localId ?? null,
      message: data.message,
      acknowledgedBy: null,
    },
  });
}

async function clearAlerts(tx: Pick<Tx, "xianyuAlert">, keys: string[]) {
  if (keys.length === 0) return;
  await tx.xianyuAlert.deleteMany({
    where: keys.length === 1 ? { key: keys[0] } : { key: { in: keys } },
  });
}

async function clearAlert(tx: Pick<Tx, "xianyuAlert">, key: string) {
  await clearAlerts(tx, [key]);
}

async function writeSyncLog(
  tx: Pick<Tx, "xianyuSyncLog">,
  data: {
    direction: "in" | "out" | "system";
    source: string;
    action: string;
    result: string;
    message?: string | null;
    localId?: bigint | number | string | null;
    serialNumber?: string | null;
    productId?: string | null;
    shopId?: string | null;
    taskId?: string | null;
    attempt?: number;
    changes?: Prisma.InputJsonValue;
  },
) {
  await tx.xianyuSyncLog.create({
    data: {
      direction: data.direction,
      source: data.source,
      action: data.action,
      result: data.result,
      message: data.message ?? null,
      localId:
        data.localId === undefined || data.localId === null
          ? null
          : String(data.localId),
      serialNumber: data.serialNumber ?? null,
      productId: data.productId ?? null,
      shopId: data.shopId ?? null,
      taskId: data.taskId ?? null,
      attempt: data.attempt ?? 0,
      changes: data.changes,
    },
  });
}

async function enqueueVerifyTask(
  tx: Pick<Tx, "xianyuTask">,
  productId: string,
  delayMs = 5000,
) {
  const id = `verify/${productId}/${Date.now()}`;
  await tx.xianyuTask.create({
    data: {
      id,
      source: "verify",
      productId,
      due: new Date(Date.now() + delayMs),
    },
  });
}

function sameImages(a: string[], b: string[]) {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

type Shops = Awaited<ReturnType<Gateway["shops"]>>;
export function shopActive(s: Shops[number]) {
  const now = Date.now() / 1000;
  return (
    s.is_valid &&
    Number(s.authorize_expires) > now &&
    (s.valid_end_time == null || s.valid_end_time > now)
  );
}
async function persistShops(shops: Shops) {
  for (const s of shops) {
    const info = {
      username: s.user_name,
      name: s.shop_name || s.user_name,
      valid: s.is_valid,
      authorizeExpires: s.authorize_expires,
      userIdentity: s.user_identity,
      userNick: s.user_nick,
      serviceSupport: s.service_support,
      isDepositEnough: s.is_deposit_enough,
      isPro: s.is_pro,
      isTrial: s.is_trial,
      validEndTime: s.valid_end_time,
      itemBizTypes: s.item_biz_types,
      rawData: json(s),
      lastSeenAt: new Date(),
    };
    await prisma.xianyuShop.upsert({
      where: { id: s.authorize_id },
      create: { id: s.authorize_id, ...info },
      update: info,
    });
  }
}
export async function syncShops(gateway?: Gateway) {
  const shops = await (gateway ?? configuredXianyuClient()).shops();
  await persistShops(shops);
  await prisma.xianyuShop.updateMany({
    where: { id: { notIn: shops.map((s) => s.authorize_id) } },
    data: { lastSeenAt: null },
  });
  for (const s of shops) {
    const key = "shop/" + s.authorize_id;
    if (
      !shopActive(s) ||
      Number(s.authorize_expires) < Date.now() / 1000 + 7 * 86400
    )
      await upsertAlert(prisma, key, {
        message:
          s.user_name +
          (shopActive(s)
            ? " 授权将在七天内到期"
            : " 授权或订购已失效，请核对店铺资质"),
      });
    else await clearAlert(prisma, key);
  }
  return listLocalShops();
}
export const listPublishTemplates = () =>
  prisma.xianyuPublishTemplate.findMany({ orderBy: { name: "asc" } });
export async function listLocalShops() {
  const [shops, templates, counts] = await Promise.all([
    prisma.xianyuShop.findMany({ orderBy: { name: "asc" } }),
    listPublishTemplates(),
    prisma.xianyuProduct.groupBy({
      by: ["shopId"],
      where: { remoteStatus: { not: -1 } },
      _count: { _all: true },
    }),
  ]);
  return shops.map((s) => ({
    id: s.id,
    name: s.name,
    username: s.username,
    valid: !!s.lastSeenAt && Number(s.authorizeExpires) > Date.now() / 1000,
    subscribed:
      s.valid &&
      (s.validEndTime === null || Number(s.validEndTime) > Date.now() / 1000),
    expires: Number(s.authorizeExpires),
    subscribedUntil: Number(s.validEndTime),
    services: s.serviceSupport,
    deposit: s.isDepositEnough,
    business: s.itemBizTypes,
    nick: s.userNick,
    trial: s.isTrial,
    pro: s.isPro,
    updatedAt: s.updatedAt.toISOString(),
    productCount: counts.find((v) => v.shopId === s.id)?._count._all ?? 0,
    templates: templates.filter((t) => t.shopId === s.id),
    templateProductId:
      templates.find((t) => t.shopId === s.id && t.isDefault)?.productId ??
      null,
  }));
}
export async function getShopPublishOptions(gateway?: Gateway) {
  let shops = await listLocalShops();
  if (!shops.length && gateway) shops = await syncShops(gateway);
  return {
    writeEnabled: xianyuWriteEnabled(),
    autoShowInShop: (await syncSettings()).autoShowInShop,
    shops: shops.map((s) => ({
      ...s,
      valid: s.valid && s.subscribed && !!s.business?.split(",").includes("2"),
      hasTemplate: s.templates.length > 0,
    })),
  };
}
type TemplateEdit = {
  id?: string;
  version?: number;
  replacement?: string;
  actor?: number;
  operation?: "save" | "default" | "delete" | "check";
  gateway?: Gateway;
};
async function validateProfile(
  raw: unknown,
  shopId: string,
  gateway?: Gateway,
) {
  const parsed = publicationProfile.safeParse(raw);
  if (!parsed.success)
    throw new DomainError(
      "INCOMPLETE",
      "请完善模板字段 " +
        parsed.error.issues
          .map((i) => {
            const label: Record<string, string> = {
              sp_biz_type: "行业",
              channel_cat_id: "商品类目",
              province: "省份",
              city: "城市",
              district: "区县",
              item_biz_type: "商品类型",
              shops: "发货地区",
            };
            return label[String(i.path.at(-1))] ?? i.path.join(".");
          })
          .join("、"),
    );
  const p = parsed.data;
  if (
    p.shops.length !== 1 ||
    p.shops[0]?.authorize_id !== shopId ||
    [24, 27].includes(p.sp_biz_type)
  )
    throw new DomainError("PROFILE", "仅支持同店普通单规格商品", 409);
  const sdk = gateway ?? configuredXianyuClient();
  const shops = await sdk.shops();
  validShop(shops, shopId, p.shops[0].service_support);
  if (
    !(await sdk.categories(2, p.sp_biz_type)).some(
      (c) =>
        c.channel_cat_id === p.channel_cat_id &&
        c.sp_biz_type === p.sp_biz_type,
    )
  )
    throw new DomainError("CATEGORY", "商品类目已失效，请重新选择", 409);
  await validateCategory(sdk, p.sp_biz_type, p.channel_cat_id, p.channel_pv);
  return { profile: { ...p, stock: 1 }, shops };
}

export async function putTemplate(
  shopId: string,
  name: string,
  raw: unknown,
  isDefault: boolean,
  productId?: string,
  opts: TemplateEdit = {},
) {
  const { id, version, actor, operation = "save", replacement } = opts;
  const previous = id
    ? await prisma.xianyuPublishTemplate.findFirst({ where: { id, shopId } })
    : null;
  if (id && (!previous || previous.version !== version)) throw stale();
  if (productId && operation === "save") {
    const source = await prisma.xianyuProduct.findFirst({
      where: {
        shopId,
        productId,
        specType: 1,
        itemBizType: 2,
        remoteStatus: { not: -1 },
      },
      select: { id: true },
    });
    if (!source)
      throw new DomainError("PROFILE", "来源必须是同店普通单规格商品", 409);
  }
  if (!previous && operation !== "save") throw stale();
  const parsed = templateDraft.safeParse(
    operation === "save" ? raw : previous?.profile,
  );
  if (!parsed.success && operation === "save")
    throw new DomainError("PROFILE", "请检查模板参数和地区格式");
  const profile = parsed.success
    ? parsed.data
    : { item_biz_type: 2 as const, shops: [{ authorize_id: shopId }] };
  if (profile.shops[0]?.authorize_id !== shopId) throw stale();
  const check: {
    validity: string;
    checkedAt: Date | null;
    issue: string | null;
    checkError: string | null;
  } = {
    validity: "unchecked",
    checkedAt: null,
    issue: null,
    checkError: null,
  };
  if (operation === "save" || operation === "check") {
    try {
      await validateProfile(profile, shopId, opts.gateway);
      check.validity = "valid";
      check.checkedAt = new Date();
    } catch (e) {
      if (e instanceof DomainError) {
        check.validity =
          e.code === "INCOMPLETE" || e.status === 400
            ? "incomplete"
            : "invalid";
        check.issue = e.message;
        check.checkedAt = new Date();
      } else {
        if (previous && operation === "check")
          Object.assign(check, {
            validity: previous.validity,
            issue: previous.issue,
            checkedAt: previous.checkedAt,
          });
        check.checkError = "暂时无法校验，请重试";
      }
    }
  }
  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<
      unknown[]
    >`SELECT authorize_id FROM xianyu_shops WHERE authorize_id=${shopId} FOR UPDATE`;
    if (!rows.length) throw stale();
    const table = tx.xianyuPublishTemplate,
      all = await table.findMany({ where: { shopId } });
    const current = all.find((t) => t.id === id);
    if (id && (!current || current.version !== version)) throw stale();
    const where = { id };
    let result;
    if (operation === "delete" && current) {
      if (
        current.isDefault &&
        all.length > 1 &&
        !all.some((t) => t.id === replacement && t.id !== id)
      )
        throw new DomainError("DEFAULT", "请指定接替的默认模板");
      result = await table.delete({ where });
      if (current.isDefault && all.length > 1)
        await table.update({
          where: { id: replacement },
          data: { isDefault: true, version: { increment: 1 } },
        });
    } else if (operation === "check")
      result = await table.update({ where, data: check });
    else {
      const primary =
        operation === "default" ||
        isDefault ||
        !all.length ||
        !!current?.isDefault;
      if (primary)
        await table.updateMany({
          where: { shopId, isDefault: true, NOT: id ? { id } : undefined },
          data: { isDefault: false, version: { increment: 1 } },
        });
      if (
        operation === "save" &&
        all.some((t) => t.name === name && t.id !== id)
      )
        throw new DomainError(
          "NAME",
          "同店模板名称重复，请更名或编辑原模板",
          409,
        );
      const data = {
        ...check,
        profile: json(profile),
        name,
        isDefault: primary,
        productId,
      };
      result = current
        ? await table.update({
            where,
            data: {
              ...(operation === "save" ? data : { isDefault: true }),
              version: { increment: 1 },
            },
          })
        : await table.create({ data: { ...data, shopId } });
    }
    await record(
      tx,
      actor,
      {
        delete: "删除商品模板",
        default: "设置默认模板",
        check: "检查商品模板",
        save: productId
          ? "提取商品模板"
          : current
            ? "编辑商品模板"
            : "新建商品模板",
      }[operation],
      undefined,
      {
        shopId,
        templateId: result.id,
        version: result.version,
        replacement,
        productId,
      },
    );
    return result;
  });
}
export async function extractPublishTemplate(
  productId: string,
  shopId: string,
  updated?: number,
  gateway?: Gateway,
) {
  const sdk = gateway ?? configuredXianyuClient();
  const [d, shops] = await Promise.all([sdk.detail(productId), sdk.shops()]);
  if (updated !== undefined && updated !== d.update_time) throw stale();
  const target = shops.find((s) => s.authorize_id === shopId && shopActive(s));
  const profile =
    target &&
    profileFromDetail(
      {
        ...d,
        publish_shop: d.publish_shop?.filter(
          (r) => r.user_name === target.user_name,
        ),
      },
      shops,
    );
  if (
    !profile ||
    profile.shops.length !== 1 ||
    [24, 27].includes(d.sp_biz_type ?? 0) ||
    d.spec_type !== 1 ||
    d.sku_items?.length
  )
    throw new DomainError("PROFILE", "模板需要有效授权的普通单规格商品", 409);
  await validateProfile(profile, shopId, sdk);
  await persistShops(shops);
  return templateDraft.parse(profile);
}
function stale() {
  return new DomainError(
    "STALE_LISTING",
    "商品已变化，请核对最新数据后再提交，当前输入已保留",
    409,
  );
}
function json(v: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(v));
}
function cents(n: number) {
  return BigInt(new Prisma.Decimal(n).mul(100).toFixed(0));
}
function stable(x: unknown): string {
  if (Array.isArray(x)) return "[" + x.map(stable).join(",") + "]";
  if (typeof x === "object" && x !== null)
    return (
      "{" +
      Object.entries(x)
        .filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, v]) => JSON.stringify(k) + ":" + stable(v))
        .join(",") +
      "}"
    );
  return JSON.stringify(x);
}
function hash(d: ProductDetail) {
  return createHash("sha256")
    .update(stable(parseExact(rawDetail(d))))
    .digest("hex");
}
function parseExact(raw: string) {
  return JSON.parse(raw, (_key, v: unknown, ctx?: { source?: string }) =>
    typeof v === "number" && Number.isInteger(v) && !Number.isSafeInteger(v)
      ? ctx?.source
      : v,
  );
}
async function lock(tx: Tx, id: bigint) {
  await tx.$queryRaw`SELECT id FROM xianyu_products WHERE id=${id} FOR UPDATE`;
  return tx.xianyuProduct.findUniqueOrThrow({
    where: { id },
    include: { shop: true },
  });
}
async function changeEmail(
  tx: Tx,
  id: bigint,
  from: string | null,
  to: string | null,
  reason: string,
  actor?: number,
  op: string = randomUUID(),
) {
  if (from === to) return;
  for (const address of [from, to].filter((a): a is string => !!a).sort())
    await tx.$queryRaw`SELECT id FROM codm_emails WHERE prefix||postfix=${address} FOR UPDATE`;
  if (to) await assertOptionalEmailForWrite(tx, to, id);
  await tx.productExtension.update({ where: { id }, data: { email: to } });
  await tx.productEmailHistory.create({
    data: {
      localId: id,
      oldEmail: from,
      newEmail: to,
      actor,
      reason,
      operationId: op,
    },
  });
  for (const address of [from, to])
    if (address)
      await syncEmailBindStatusFromProducts(tx, address, CODM_GAME_KEY);
}
async function confirm(
  tx: Tx,
  row: XianyuProduct,
  cycle: number,
  input?: AdminAccountSellInput,
  actor?: number,
) {
  const auto = !input;
  const eventKey = auto ? "remote-sold/" + row.id + "/" + cycle : randomUUID();
  const sale = await tx.productSale.create({
    data: {
      eventKey,
      localId: row.id,
      method: auto ? "remote" : "manual",
      saleSource: input?.saleSource ?? (auto ? "xianyu" : "other"),
      soldAt: input?.soldAt ? new Date(input.soldAt) : null,
      soldPrice: input ? cents(input.soldPrice) : null,
      cost: row.costPrice?.mul(100).toFixed(0)
        ? BigInt(row.costPrice.mul(100).toFixed(0))
        : null,
      remark: input?.remark,
      confirmedBy: actor,
    },
  });
  await changeEmail(tx, row.id, row.email, null, "成交释放", actor, eventKey);
  await record(tx, actor, "确认售出", Number(row.id), {
    saleId: sale.id,
    source: sale.saleSource,
    price: input?.soldPrice ?? null,
    time: input?.soldAt ?? null,
  });
  await clearAlert(tx, "review/" + row.id);
  if (!sale.soldAt || sale.soldPrice === null)
    await upsertAlert(tx, "sale/" + row.id, {
      localId: row.id,
      productId: row.productId,
      message: "已成交，请补录实际成交价和时间",
    });
}
type Expected = {
  action: string;
  requestId: string;
  requestedAt: number;
  patch?: Record<string, unknown>;
  schedule?: string;
};
function converged(expected: Expected, d: ProductDetail) {
  if (expected.action === "delete") return d.product_status === -1;
  if (expected.action === "publish")
    return (
      d.product_status === 22 &&
      d.publish_status === 3 &&
      d.publish_shop?.some((r) => r.status === 1 && Number(r.item_id) > 0)
    );
  if (expected.action === "downShelf" || expected.action === "sell")
    return d.product_status !== 22;

  return Object.entries(expected.patch ?? {}).every(([key, v]) =>
    key === "publish_shop"
      ? (v as Record<string, unknown>[]).every((p) =>
          d.publish_shop?.some((r) =>
            Object.entries(p).every(
              ([field, value]) =>
                stable(r[field as keyof typeof r]) === stable(value),
            ),
          ),
        )
      : stable(d[key as keyof ProductDetail]) === stable(v),
  );
}
type ListMeta = {
  source?: number;
  spec_type?: number;
  district_id?: number;
  update_time?: number;
  task_result?: number;
  err_msg?: string;
  err_code?: string;
  task_time?: number;
  task_type?: number;
  user_name?: string;
};
function projectListing(
  r: NonNullable<ProductDetail["publish_shop"]>[number],
  shops: Shops,
  position: number,
) {
  const matches = shops.filter((s) => s.user_name === r.user_name);
  return {
    position,
    userName: r.user_name,
    authorizeId: matches.length === 1 ? matches[0]?.authorize_id : null,
    itemId:
      r.item_id === undefined
        ? undefined
        : r.item_id && r.item_id !== "0"
          ? String(r.item_id)
          : null,
    status: r.status,
    province: r.province,
    city: r.city,
    district: r.district,
    title: r.title,
    content: r.content,
    images: r.images === null ? Prisma.DbNull : r.images,
    whiteImages: r.white_images,
    serviceSupport: r.service_support,
    expressWay: r.express_way,
    isSelfPickup: r.is_self_pickup,
  };
}
export async function syncProductById(
  productId: string,
  source = "sync",
  gateway?: Gateway,
  cachedShops?: Shops,
  shopSynced = false,
  meta: ListMeta = {},
  previewHash?: string,
  version?: string,
) {
  const sdk = gateway ?? configuredXianyuClient();
  const previous = await prisma.xianyuMirror.findUnique({
    where: { productId },
  });
  const fallback = previous
    ? {
        title: previous.title,
        price: Number(previous.price),
        stock: previous.stock,
      }
    : undefined;
  let d: ProductDetail;
  try {
    d = await sdk.detail(productId, fallback);
  } catch (error) {
    if (error instanceof XianyuError && error.message.includes("格式异常")) {
      await prisma.productSyncState.updateMany({
        where: { product: { productId } },
        data: {
          protection: "invalid",
          syncState: "failed",
          syncMessage: error.message,
        },
      });
      await upsertAlert(prisma, "invalid/" + productId, {
        productId,
        localId: previous?.id,
        message: error.message,
      });
    }
    throw error;
  }
  const shops = cachedShops ?? (await sdk.shops());
  if (!shopSynced) await persistShops(shops);
  const digest = hash(d);
  if (previewHash && previewHash !== digest) throw stale();

  let verifiedSameSecond = false;
  if (previous?.snapshotId && previous.updateTime === BigInt(d.update_time)) {
    const snap = await prisma.productSnapshot.findUnique({
      where: { id: previous.snapshotId },
    });
    if (snap?.contentHash !== digest) {
      if (hash(await sdk.detail(productId, fallback)) !== digest) {
        const message = "同秒详情不一致，已暂停销售，请重新核对";
        const affected = await prisma.productSyncState.updateMany({
          where: {
            id: previous.id,
            product: { snapshotId: previous.snapshotId },
          },
          data: {
            protection: "conflict",
            syncState: "failed",
            syncMessage: message,
          },
        });
        if (affected.count)
          await upsertAlert(prisma, "sync/" + previous.id, {
            localId: previous.id,
            productId,
            message,
          });
        throw stale();
      }
      verifiedSameSecond = true;
    }
  }
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${productId},0))`;
    const old = await tx.xianyuMirror.findUnique({ where: { productId } });
    const before = old ? await lock(tx, old.id) : null;
    if (version && before?.updatedAt.toISOString() !== version) throw stale();
    const state = old
      ? await tx.productSyncState.findUniqueOrThrow({ where: { id: old.id } })
      : null;
    if (old && old.updateTime > BigInt(d.update_time) && previewHash)
      throw stale();
    if (old && old.updateTime > BigInt(d.update_time)) {
      await writeSyncLog(tx, {
        direction: "in",
        source,
        action: "忽略旧版本",
        result: "skipped",
        localId: old.id,
        productId,
        changes: { incoming: d.update_time, current: String(old.updateTime) },
      });
      return { action: "忽略旧版本", product: before };
    }
    const snapshot = before?.snapshotId
      ? await tx.productSnapshot.findUnique({
          where: { id: before.snapshotId },
        })
      : null;
    const changed = snapshot?.contentHash !== digest;
    if (
      changed &&
      snapshot &&
      old?.updateTime === BigInt(d.update_time) &&
      (!verifiedSameSecond || previous?.snapshotId !== snapshot.id)
    )
      throw stale();
    const first = state
      ? !state.baseline
      : source === "full" || source === "migration" || source === "repair";
    const status = d.product_status;
    const rows = d.publish_shop?.map((r, i) => projectListing(r, shops, i));
    const active = rows?.filter((r) => r.status === 1) ?? [];
    const known =
      [-1, 21, 22, 23, 31, 33, 36].includes(status) &&
      (status === -1 ||
        [-1, 1, 2, 3, 4, 5, 9].includes(d.publish_status ?? -2));
    const ambiguous =
      status !== -1 &&
      (active.length > 1 ||
        (active.length === 1
          ? !active[0]?.authorizeId
          : !!rows?.some((r) => !r.authorizeId)) ||
        (status === 33 && !rows?.length) ||
        (status === 22 && (!active[0]?.authorizeId || !active[0].itemId)));
    const issue = !known ? "unknown" : ambiguous ? "listing" : null;
    const listed = status === 22 && d.publish_status === 3 && !issue;
    const cycle = (state?.cycle ?? 0) + (listed && !state?.inCycle ? 1 : 0);
    let handled = state?.handled ?? null;
    let review = state?.review ?? null;
    const auto =
      status === 33 &&
      !issue &&
      !first &&
      handled !== cycle &&
      review !== "history" &&
      !before?.saleId;
    if (status === 33 && !issue) handled = cycle;
    if (first && status === 33 && !before?.saleId) review = "history";
    if (!first && !before?.saleId && review !== "history" && known) {
      if (before?.remoteStatus === 22 && status === 31) review = "down";
      else if (before?.remoteStatus !== 23 && status === 23) review = "stock";
      else if (status !== 31 && status !== 23) review = null;
    }
    const saved = state?.syncExpected as Expected | null;
    const expected = saved?.requestId ? saved : null;
    const done = !!expected && !issue && converged(expected, d);
    const failed =
      expected &&
      !done &&
      meta.task_result === 2 &&
      Number(meta.task_time) >= Math.floor(expected.requestedAt / 1000) &&
      (meta.user_name === undefined ||
        rows?.some((a) => a.userName === meta.user_name)) &&
      (expected.action === "publish"
        ? [10, 11].includes(meta.task_type ?? 0)
        : expected.action === "edit" && meta.task_type === 13);
    const scheduled = expected?.schedule
      ? Date.parse(expected.schedule.replace(" ", "T") + "+08:00")
      : 0;
    const timeout =
      expected &&
      !done &&
      Date.now() - Math.max(scheduled || 0, expected.requestedAt) >
        VERIFY_TIMEOUT_MS;
    const scheduleMessage =
      scheduled && !done && Date.now() < scheduled
        ? (d.specify_publish_time === expected?.schedule
            ? "已确认排期 "
            : "等待确认排期 ") + expected?.schedule
        : null;
    const message = issue
      ? "远端状态或刊登归属异常，暂停销售：" + issue
      : failed
        ? "平台发布失败 " + (meta.err_code ?? "") + " " + (meta.err_msg ?? "")
        : timeout
          ? "等待远端确认超时，请核实"
          : null;
    const pending = expected && !done && !failed && !timeout;
    const protection =
      issue ??
      (state?.protection === "revoked" && status === 22 ? "revoked" : null);
    const listFresh =
      meta.update_time != null &&
      meta.update_time >= Number(old?.listUpdateTime ?? 0);
    const snapshotId = changed ? randomUUID() : before!.snapshotId!;
    const data = {
      title: d.title,
      price: d.price,
      productStatus: status,
      publishStatus: d.publish_status,
      updateTime: d.update_time,
      stock: d.stock,
      originalPrice: d.original_price,
      expressFee: d.express_fee,
      sold: d.sold,
      itemBizType: d.item_biz_type,
      spBizType: d.sp_biz_type,
      channelCatId: d.channel_cat_id,
      outerId: d.outer_id,
      stuffStatus: d.stuff_status,
      channelPv:
        d.channel_pv === undefined
          ? undefined
          : d.channel_pv === null
            ? Prisma.DbNull
            : json(d.channel_pv),
      detailImages: d.detail_images === null ? Prisma.DbNull : d.detail_images,
      createTime: d.create_time,
      onlineTime: d.online_time,
      offlineTime: d.offline_time,
      soldTime: d.sold_time,
      specifyPublishTime: d.specify_publish_time,
      specType: d.sku_items?.length
        ? 2
        : (d.spec_type ??
          (source === "create" ? 1 : listFresh ? meta.spec_type : undefined)),
      ...(listFresh
        ? {
            source: meta.source,
            districtId: meta.district_id,
            listUpdateTime: meta.update_time,
          }
        : {}),
      snapshotId,
      lastSyncedAt: new Date(),
    };
    const mirror = old
      ? await tx.xianyuMirror.update({
          where: { id: old.id },
          data: {
            ...data,
            ...(!changed &&
            (!listFresh ||
              ((meta.spec_type ?? old.specType) === old.specType &&
                (meta.source ?? old.source) === old.source &&
                (meta.district_id ?? old.districtId) === old.districtId))
              ? { updatedAt: old.updatedAt }
              : {}),
          },
        })
      : await tx.xianyuMirror.create({
          data: { ...data, productId, extension: { create: {} } },
        });
    const id = mirror.id;
    if (changed) {
      await tx.productSnapshot.create({
        data: {
          id: snapshotId,
          localId: id,
          source,
          payloadText: rawDetail(d),
          contentHash: digest,
        },
      });
    }
    if (rows || d.publish_shop === null) {
      const previousRows = await tx.productListing.findMany({
        where: { localId: id },
        orderBy: { position: "asc" },
      });
      if (
        changed ||
        previousRows.some((r, i) => r.authorizeId !== rows?.[i]?.authorizeId)
      ) {
        await tx.productListing.deleteMany({ where: { localId: id } });
        if (rows?.length)
          await tx.productListing.createMany({
            data: rows.map((r) => {
              const candidates = previousRows.filter(
                (p) =>
                  p.userName === r.userName &&
                  (!r.itemId || !p.itemId || r.itemId === p.itemId),
              );
              const prior = candidates.length === 1 ? candidates[0] : undefined;
              return {
                ...(prior
                  ? { ...prior, images: prior.images ?? Prisma.DbNull }
                  : {}),
                ...Object.fromEntries(
                  Object.entries(r).filter(([, v]) => v !== undefined),
                ),
                position: r.position,
                userName: r.userName,
                localId: id,
              };
            }),
          });
        if (!changed)
          await tx.xianyuMirror.update({
            where: { id },
            data: { updatedAt: new Date() },
          });
      }
    }
    if (changed) {
      await writeSyncLog(tx, {
        direction: "in",
        source,
        action: old ? "同步闲鱼变更" : "拉取闲鱼商品",
        result: "done",
        productId,
        localId: id,
        changes: {
          snapshotId,
          before: before?.remoteStatus ?? null,
          after: status,
        },
      });
    }
    if (changed || source === "full")
      await tx.productSnapshot.deleteMany({
        where: {
          localId: id,
          id: { not: snapshotId },
          observedAt: { lt: new Date(Date.now() - 90 * 86400000) },
        },
      });
    const stateData = {
      cycle,
      handled,
      review,
      protection,
      baseline: true,
      inCycle: listed || (status === 22 && !!state?.inCycle),
      syncState: message ? "failed" : pending ? "verifying" : "synced",
      syncMessage: message ?? scheduleMessage,
      syncExpected: pending ? json(expected) : Prisma.DbNull,
    };
    if (
      !state ||
      changed ||
      state.syncState !== stateData.syncState ||
      state.protection !== protection ||
      state.syncMessage !== stateData.syncMessage ||
      state.inCycle !== stateData.inCycle ||
      state.handled !== handled ||
      state.review !== review ||
      done
    )
      await tx.productSyncState.upsert({
        where: { id },
        create: { id, ...stateData },
        update: stateData,
      });
    if (expected?.requestId && !pending) {
      await writeSyncLog(tx, {
        direction: "out",
        source,
        action: expected.action,
        productId,
        localId: id,
        result: done ? "done" : "failed",
        message,
        changes: { requestId: expected.requestId },
      });
      if (expected.action === "publish")
        await tx.publicationRequest.updateMany({
          where: { productId, stage: "publishing" },
          data: done
            ? { stage: "done", pending: Prisma.DbNull, message: null }
            : failed
              ? { stage: "ready", message }
              : { stage: "verify", message },
        });
      await tx.xianyuOperation.updateMany({
        where: { id: expected.requestId },
        data: { result: done ? "confirmed" : "failed", message },
      });
    }
    if (listed)
      await tx.publicationRequest.updateMany({
        where: { productId, stage: { in: ["verify", "ready"] } },
        data: { stage: "done", pending: Prisma.DbNull, message: null },
      });
    if (review === "history") {
      await upsertAlert(tx, "history/" + id, {
        localId: id,
        productId,
        message: "历史成交证据待核实，请确认实际成交情况",
      });
      await tx.migrationReview.upsert({
        where: { localId: id },
        create: { localId: id, evidence: { status, snapshotId } },
        update: {},
      });
    } else await clearAlert(tx, "history/" + id);
    if (d.stock > 1 && status === 22)
      await upsertAlert(tx, "stock/" + id, {
        localId: id,
        productId,
        message: "库存大于 1，请核实重复销售风险",
      });
    else await clearAlert(tx, "stock/" + id);
    if (auto)
      await confirm(
        tx,
        before ?? (await tx.xianyuProduct.findUniqueOrThrow({ where: { id } })),
        cycle,
      );
    if (message)
      await upsertAlert(tx, "sync/" + id, { localId: id, productId, message });
    else await clearAlerts(tx, ["sync/" + id, "invalid/" + productId]);
    if (review && review !== "history")
      await upsertAlert(tx, "review/" + id, {
        localId: id,
        productId,
        message:
          review === "stock"
            ? "已售罄，请核实是否成交"
            : "手动下架，请确认成交或暂时下架",
      });
    else await clearAlert(tx, "review/" + id);
    if (before?.saleId && status === 22)
      await upsertAlert(tx, "urgent/" + id, {
        localId: id,
        productId,
        message: "已成交但远端仍在售，请立即核对并下架",
      });
    else await clearAlert(tx, "urgent/" + id);
    if (
      listed &&
      d.stock > 0 &&
      before?.showInShop &&
      !before.serialNumber &&
      !before.saleId &&
      !before.ignored &&
      review !== "history" &&
      !protection
    )
      await tx.productExtension.update({
        where: { id },
        data: { serialNumber: await nextCodmSerial(tx) },
      });
    return {
      action: old ? "已同步商品详情" : first ? "历史商品建档" : "已拉取新商品",
      product: await tx.xianyuProduct.findUniqueOrThrow({ where: { id } }),
    };
  }, TX_OPTIONS);
}
export async function verifyProductNow(
  id: number,
  actor?: number,
  gateway?: Gateway,
): Promise<AdminAccount> {
  const existing = await prisma.xianyuProduct.findUnique({ where: { id } });
  if (!existing) throw new DomainError("NOT_FOUND", "商品不存在", 404);

  await syncProductById(existing.productId, "manual", gateway);

  const [fresh, definitions] = await Promise.all([
    prisma.xianyuProduct.findUniqueOrThrow({
      where: { id },
      include: { shop: true },
    }),
    listAttributeDefinitionsForGame(prisma, CODM_GAME_KEY),
  ]);

  if (actor) {
    await record(prisma, actor, "手动核对闲鱼状态", id, {
      productId: fresh.productId,
      remoteStatus: fresh.remoteStatus,
      syncState: fresh.syncState,
    });
  }

  return serializeAdminProduct(fresh, definitions, CODM_GAME_KEY);
}

async function readProduct(id: number) {
  const row = await prisma.xianyuProduct.findUnique({
    where: { id },
    include: { shop: true },
  });
  if (!row) throw new DomainError("NOT_FOUND", "商品不存在", 404);
  return row;
}
async function responseFor(id: number) {
  const row = await readProduct(id);
  return serializeAdminProduct(
    row,
    await listAttributeDefinitionsForGame(prisma, CODM_GAME_KEY),
    CODM_GAME_KEY,
  );
}
function requireWrites() {
  if (!xianyuWriteEnabled())
    throw new DomainError("DISABLED", "闲鱼写入未启用", 409);
}
function validShop(shops: Shops, id: string, service?: string) {
  const s = shops.find((v) => v.authorize_id === id);
  if (!s || !shopActive(s) || !s.item_biz_types?.split(",").includes("2"))
    throw new DomainError(
      "INVALID_SHOP",
      "请检查授权期限、有效订购和普通商品准入",
      409,
    );
  if (
    service &&
    service.split(",").some((v) => !s.service_support?.split(",").includes(v))
  )
    throw new DomainError("INVALID_SERVICE", "店铺未开通所选服务", 409);
  return s;
}
async function preflight(row: XianyuProduct, sdk: Gateway) {
  requireWrites();
  if (row.syncState === "verifying")
    throw new DomainError("VERIFYING", "上一笔变更仍在确认，请先同步", 409);
  const d = await sdk.detail(row.productId);
  const snap =
    row.snapshotId &&
    (await prisma.productSnapshot.findUnique({
      where: { id: row.snapshotId },
    }));
  if (
    !snap ||
    hash(d) !== snap.contentHash ||
    BigInt(d.update_time) !== row.remoteUpdateTime
  ) {
    await syncProductById(row.productId, "pre-write", sdk);
    throw stale();
  }
  if (
    d.item_biz_type !== 2 ||
    row.specType !== 1 ||
    d.sku_items?.length ||
    [24, 27].includes(d.sp_biz_type ?? 0) ||
    !row.shopId ||
    row.protection ||
    ![-1, 21, 22, 23, 31, 33, 36].includes(d.product_status)
  )
    throw new DomainError(
      "READ_ONLY",
      "商品类型、规格、归属或状态待核实，仅允许同步",
      409,
    );
  return d;
}
async function submit(
  row: XianyuProduct,
  action: string,
  actor: number | undefined,
  send: () => Promise<unknown>,
  patch?: Record<string, unknown>,
  schedule?: string,
  publicationId?: string,
) {
  const requestId = randomUUID();
  const expected = {
    requestId,
    action,
    patch,
    schedule,
    requestedAt: Date.now(),
  };
  await prisma.$transaction(async (tx) => {
    const current = await lock(tx, row.id);
    if (
      current.updatedAt.getTime() !== row.updatedAt.getTime() ||
      current.syncState === "verifying"
    )
      throw stale();
    if (publicationId) {
      const claimed = await tx.publicationRequest.updateMany({
        where: { id: publicationId, stage: "ready", productId: row.productId },
        data: {
          stage: "publishing",
          message: null,
          pending: json({ publishNow: !schedule, schedule }),
        },
      });
      if (!claimed.count) throw stale();
    }
    await record(tx, actor, "提交闲鱼操作", Number(row.id), {
      before: productSnapshot(current),
      publicationId,
      schedule,
      action,
      requestId,
      fields: Object.keys(patch ?? {}),
    });
    await tx.xianyuOperation.create({
      data: {
        id: requestId,
        productId: row.productId,
        action,
        actor,
        expected: json(expected),
      },
    });
    await tx.productSyncState.update({
      where: { id: row.id },
      data: {
        syncState: "verifying",
        syncMessage: schedule ? "定时上架 " + schedule : null,
        syncExpected: json(expected),
      },
    });
    await enqueueVerifyTask(tx, row.productId, 5000);
    await writeSyncLog(tx, {
      direction: "out",
      source: actor ? "admin" : "sync",
      action,
      productId: row.productId,
      localId: row.id,
      shopId: row.shopId,
      result: "verifying",
      changes: { requestId, fields: Object.keys(patch ?? {}) },
    });
  });
  try {
    await send();
    await prisma.xianyuOperation.updateMany({
      where: { id: requestId, result: "pending" },
      data: { result: "accepted" },
    });
  } catch (e) {
    const rejected = e instanceof XianyuError && e.rejected;
    const message =
      e instanceof XianyuError ? e.message : "请求结果未知，请核对远端后再操作";
    await prisma.$transaction(async (tx) => {
      const current = await lock(tx, row.id);
      if ((current.syncExpected as Expected | null)?.requestId !== requestId)
        return;
      if (rejected && publicationId)
        await tx.publicationRequest.updateMany({
          where: { id: publicationId, stage: "publishing" },
          data: { stage: "ready", message },
        });
      await tx.xianyuOperation.update({
        where: { id: requestId },
        data: { result: rejected ? "failed" : "unknown", message },
      });
      await tx.productSyncState.update({
        where: { id: row.id },
        data: {
          syncMessage: message,
          ...(rejected
            ? { syncExpected: Prisma.DbNull, syncState: "failed" }
            : {}),
        },
      });
      await upsertAlert(tx, "sync/" + row.id, {
        localId: row.id,
        productId: row.productId,
        message,
      });
    });
    throw new DomainError("REMOTE", message, 502);
  }
}
async function validateCategory(
  sdk: Gateway,
  industry: number,
  category: string,
  values: unknown,
) {
  const entries = Array.isArray(values) ? values : [];
  if (new Set(entries.map((a) => a.property_id)).size !== entries.length)
    throw new DomainError("CATEGORY", "类目属性重复，请重新选择");
  const seen = new Set<string>();
  const allowed = new Set<string>();
  async function check(sub?: string) {
    if (seen.has(sub ?? "") || seen.size >= 32)
      throw new DomainError("CATEGORY", "属性层级异常，请刷新类目", 409);
    seen.add(sub ?? "");
    const properties = await sdk.properties({
      item_biz_type: 2,
      sp_biz_type: industry,
      channel_cat_id: category,
      sub_property_id: sub,
    });
    for (const field of properties) {
      allowed.add(field.property_id);
      const entry = entries.find((v) => v.property_id === field.property_id);
      const item = field.items?.find((v) => v.value_id === entry?.value_id);
      if (
        (field.required === 1 && !entry) ||
        (entry && field.items?.length && !item)
      )
        throw new DomainError(
          "CATEGORY",
          "请重新选择类目属性 " + field.property_name,
          400,
        );
      if (item?.sub_property_id) await check(item.sub_property_id);
    }
  }
  await check();
  if (entries.some((v) => !allowed.has(v.property_id)))
    throw new DomainError("CATEGORY", "类目属性已失效，请刷新重选", 400);
}
type PendingPublication = Pick<
  AdminAccountCreateInput,
  | "attributes"
  | "email"
  | "remark"
  | "costPrice"
  | "showInShop"
  | "publishNow"
  | "schedule"
>;
const requestSelect = {
  id: true,
  requestId: true,
  stage: true,
  productId: true,
  shopId: true,
  message: true,
  updatedAt: true,
} as const;
const requests = prisma.publicationRequest;
export async function publicationProgress(
  owner: string,
  requestId?: string,
  shopId?: string,
) {
  const rows = await requests.findMany({
    where: {
      owner,
      shopId,
      requestId,
      ...(!requestId ? { stage: { notIn: ["done", "rejected"] } } : {}),
    },
    select: { ...requestSelect, snapshot: true },
    orderBy: { updatedAt: "desc" },
    take: 100,
  });
  return rows.map(({ snapshot, ...row }) => ({
    ...row,
    title: (snapshot as { title?: string }).title,
  }));
}
function progressError(message: string) {
  return new DomainError("PUBLICATION_PENDING", message, 409);
}
export async function createXianyuProduct(
  input: AdminAccountCreateInput,
  actor?: number,
  gateway?: Gateway,
  owner = "admin/" + actor,
): Promise<AdminAccount> {
  requireWrites();
  const requestId = input.requestId ?? randomUUID();
  const digest = createHash("sha256").update(stable(input)).digest("hex");
  const { shopId } = input;
  const key = { owner_shopId_requestId: { owner, shopId, requestId } };
  const replay = async () => {
    const old = await requests.findUniqueOrThrow({ where: key });
    if (old.digest !== digest)
      throw new DomainError(
        "REQUEST_CHANGED",
        "请求内容已变更，请先核实原操作",
        409,
      );
    if (["done", "publishing"].includes(old.stage) && old.productId) {
      const row = await prisma.xianyuMirror.findUniqueOrThrow({
        where: { productId: old.productId },
      });
      return responseFor(Number(row.id));
    }
    if (old.stage === "rejected")
      throw new DomainError("REJECTED", old.message ?? "平台已拒绝创建");
    throw progressError(old.message ?? "请在发布记录中核实进度，勿重复创建");
  };
  if (await requests.findUnique({ where: key })) return replay();
  if ("merchant" in input)
    throw new DomainError("PROFILE", "新建商品必须使用店铺模板");
  const sdk = gateway ?? configuredXianyuClient();
  const t = await prisma.xianyuPublishTemplate.findFirst({
    where: {
      shopId,
      ...(input.templateId ? { id: input.templateId } : { isDefault: true }),
    },
  });
  if (
    !t ||
    (input.templateVersion !== undefined && input.templateVersion !== t.version)
  )
    throw new DomainError(
      "TEMPLATE",
      "模板已变更或缺失，请重新加载或配置模板",
      409,
    );
  const raw = templateDraft.safeParse(t.profile);
  if (!raw.success)
    throw new DomainError("TEMPLATE", "模板缺少必要参数，请先完善模板", 409);
  const { profile, shops } = await validateProfile(raw.data, shopId, sdk).catch(
    async (error) => {
      const data =
        error instanceof DomainError
          ? {
              validity: error.status === 400 ? "incomplete" : "invalid",
              issue: error.message,
              checkedAt: new Date(),
              checkError: null,
            }
          : { checkError: "暂时无法校验，请重试" };
      await prisma.xianyuPublishTemplate.updateMany({
        where: { id: t.id, version: t.version },
        data,
      });
      throw error;
    },
  );
  const attributes = normalizeAccountAttributesForWrite(
    input.attributes,
    await listAttributeDefinitionsForGame(prisma, CODM_GAME_KEY),
  );
  const mailbox = input.email
    ? await assertOptionalEmailForWrite(prisma, input.email)
    : null;
  publicContent(input);
  const {
    remark,
    costPrice,
    showInShop,
    publishNow,
    schedule,
    title,
    images,
    price,
    description,
  } = input;
  const pending = json({
    mailboxId: mailbox?.id.toString(),
    remark,
    costPrice,
    showInShop,
    publishNow,
    schedule,
    attributes,
  });
  const snapshot = json({
    templateId: t.id,
    templateName: t.name,
    version: t.version,
    profile,
    title,
    price,
    schedule,
    publishNow,
  });
  const op = await prisma
    .$transaction(async (tx) => {
      if (
        !(
          await tx.xianyuPublishTemplate.updateMany({
            where: { id: t.id, version: t.version },
            data: {
              validity: "valid",
              checkedAt: new Date(),
              issue: null,
              checkError: null,
            },
          })
        ).count
      )
        throw stale();
      return tx.publicationRequest.create({
        data: {
          actor,
          owner,
          shopId,
          requestId,
          digest,
          stage: "creating",
          pending,
          snapshot,
        },
      });
    })
    .catch((e) => {
      if (e.code === "P2002") return null;
      throw e;
    });
  if (!op) return replay();
  let productId: string;
  try {
    const created = await sdk.create(
      { title, images, price, description },
      profile,
      shops,
    );
    productId = created.product_id;
  } catch (e) {
    const rejected = e instanceof XianyuError && e.rejected;
    const message = rejected
      ? e.message
      : "创建结果未知，请先核实闲管家商品，勿重复提交";
    await requests.update({
      where: { id: op.id },
      data: {
        stage: rejected ? "rejected" : "unknown",
        message,
        ...(rejected ? { pending: Prisma.DbNull } : {}),
      },
    });
    if (rejected) throw new DomainError("REJECTED", message);
    throw progressError(message);
  }
  await requests.update({
    where: { id: op.id },
    data: { productId, stage: "local" },
  });
  return resumePublication(op.id, owner, {}, sdk);
}
type Recovery = {
  email?: string | null;
  productId?: string;
  schedule?: string | null;
  verifyOnly?: boolean;
};
export async function resumePublication(
  id: string,
  owner: string,
  patch: Recovery = {},
  gateway?: Gateway,
) {
  const op = await requests.findFirst({ where: { id, owner } });
  if (!op) throw new DomainError("NOT_FOUND", "未找到发布操作", 404);
  const { shopId } = op,
    actor = op.actor ?? undefined;
  const sdk = gateway ?? configuredXianyuClient();
  if (!op.pending) throw stale();
  const data = op.pending as PendingPublication & { mailboxId?: string };
  if (!op.productId) {
    if (
      !patch.productId ||
      !(
        op.stage === "unknown" ||
        (op.stage === "creating" &&
          Date.now() - op.updatedAt.getTime() > 120000)
      )
    )
      throw progressError("请核实原建品结果");
    const d = await sdk.detail(patch.productId);
    const snap = op.snapshot as { title: string; price: number };
    const shop = validShop(await sdk.shops(), shopId);
    if (
      d.product_status !== 21 ||
      d.publish_status !== 2 ||
      d.item_biz_type !== 2 ||
      d.price !== Number(cents(snap.price)) ||
      d.publish_shop?.length !== 1 ||
      d.publish_shop[0]?.user_name !== shop.user_name ||
      d.publish_shop[0]?.title?.trim() !== snap.title.trim() ||
      !d.create_time ||
      Math.abs(d.create_time * 1000 - op.createdAt.getTime()) > 300000
    )
      throw new DomainError("CLAIM", "无法确认同店草稿归属，请人工核查", 409);
    await prisma.$transaction(async (tx) => {
      await tx.publicationRequest.update({
        where: { id, stage: op.stage },
        data: { productId: patch.productId, stage: "local" },
      });
      await record(tx, actor, "核实建品归属", undefined, {
        id,
        productId: patch.productId,
      });
    });
    return resumePublication(id, owner, {}, sdk);
  }
  const productId = op.productId;
  if (patch.verifyOnly) {
    if (!["publishing", "verify"].includes(op.stage)) throw stale();
    const { product } = await syncProductById(productId, "verify", sdk);
    if (!product || product.shopId !== shopId) throw stale();
    if (
      op.stage === "verify" &&
      product.remoteStatus === 21 &&
      product.publishStatus === 2 &&
      !product.protection &&
      !product.review &&
      !product.saleId &&
      product.syncState === "synced"
    ) {
      const d = await preflight(product, sdk);
      if (!d.specify_publish_time) {
        await prisma.$transaction(async (tx) => {
          const current = await lock(tx, product.id);
          if (current.updatedAt.getTime() !== product.updatedAt.getTime())
            throw stale();
          await tx.publicationRequest.update({
            where: { id, stage: "verify" },
            data: {
              stage: "ready",
              message: "已人工核实为未排期草稿，请确认是否重新上架",
            },
          });
          await record(tx, actor, "复核上架结果", Number(product.id), {
            id,
            productId,
          });
        });
      }
    }
    return responseFor(Number(product.id));
  }
  let localId: number;
  if (op.stage === "local") {
    try {
      const synced = await syncProductById(productId, "create", sdk);
      if (!synced.product) throw stale();
      localId = Number(synced.product.id);

      await prisma.$transaction(async (tx) => {
        const row = await lock(tx, BigInt(localId));
        if (
          row.saleId ||
          row.remoteStatus !== 21 ||
          row.publishStatus !== 2 ||
          row.shopId !== shopId ||
          row.protection
        )
          throw stale();
        const ext = await tx.productExtension.findUniqueOrThrow({
          where: { id: row.id },
        });
        if (
          ext.visibilityChosen ||
          ext.costPrice !== null ||
          ext.remark ||
          ext.email ||
          Object.keys(ext.attributes as object).length
        )
          throw new DomainError("LOCAL", "本地资料已被修改，请核对后处理", 409);
        await tx.productExtension.update({
          where: { id: row.id },
          data: {
            visibilityChosen: true,
            showInShop: data.showInShop,
            attributes: json(data.attributes),
            remark: data.remark,
            costPrice: data.costPrice == null ? null : cents(data.costPrice),
          },
        });
        const mailbox =
          patch.email === undefined && data.mailboxId
            ? await tx.codmEmail.findUniqueOrThrow({
                where: { id: BigInt(data.mailboxId) },
              })
            : null;
        await changeEmail(
          tx,
          row.id,
          row.email,
          mailbox ? mailbox.prefix + mailbox.postfix : (patch.email ?? null),
          "新建绑定",
          actor,
          id,
        );
        const publish = data.publishNow || data.schedule;
        await tx.publicationRequest.update({
          where: { id, stage: "local" },
          data: {
            stage: publish ? "ready" : "done",
            message: null,
            pending: publish
              ? json({ publishNow: data.publishNow, schedule: data.schedule })
              : Prisma.DbNull,
          },
        });
        await tx.xianyuOperation.create({
          data: {
            id: "enrich/" + id,
            productId,
            action: "enrich",
            actor,
            result: "pending",
          },
        });
        await record(tx, actor, "创建商品", localId, {
          productId,
          requestId: op.requestId,
          template: op.snapshot,
        });
        await clearAlert(tx, "create/" + productId);
      });
    } catch (e) {
      const message =
        e instanceof DomainError ? e.message : "请核对邮箱、远端草稿和本地资料";
      if (
        (
          await requests.updateMany({
            where: { id, stage: "local" },
            data: { message },
          })
        ).count
      )
        await upsertAlert(prisma, "create/" + productId, {
          productId,
          message: "建品已受理，" + message,
        });
      throw progressError("商品已创建，请从发布记录继续保存。" + message);
    }
  } else {
    if (op.stage !== "ready") throw progressError("操作已处理，请核对进度");
    localId = Number(
      (await prisma.xianyuMirror.findUniqueOrThrow({ where: { productId } }))
        .id,
    );
  }
  if (data.publishNow || data.schedule) {
    const schedule =
      patch.schedule === undefined
        ? data.schedule
        : (patch.schedule ?? undefined);
    if (
      schedule &&
      Date.parse(schedule.replace(" ", "T") + "+08:00") <= Date.now()
    )
      throw progressError("原排期已过。如需继续发布，请选择立即上架");
    const row = await readProduct(localId);
    if (
      row.shopId !== shopId ||
      row.publishStatus !== 2 ||
      row.remoteStatus !== 21 ||
      row.protection ||
      row.saleId ||
      row.review ||
      !row.stock
    )
      throw progressError("上架条件变化，请核对原商品");
    try {
      const d = await preflight(row, sdk);
      const shop = validShop(await sdk.shops(), shopId);
      if (!d.publish_shop?.some((r) => r.user_name === shop.user_name))
        throw stale();
      await submit(
        row,
        "publish",
        actor,
        () => sdk.publish(productId, [shop.user_name], schedule),
        undefined,
        schedule,
        id,
      );
    } catch (e) {
      const latest = await requests.findUniqueOrThrow({ where: { id } });
      if (latest.stage === "ready")
        throw progressError(
          "商品已创建，请仅重试上架。" +
            (e instanceof DomainError ? e.message : "请核实上架条件"),
        );
      if (latest.stage !== "publishing" && latest.stage !== "done") throw e;
    }
  }
  return responseFor(localId);
}
function minimalPatch(row: XianyuProduct, input: AdminAccountUpdateInput) {
  const patch: Record<string, unknown> = {};
  const listing: Record<string, unknown> = {};
  if (input.price != null && input.price !== Number(row.price))
    patch.price = Number(cents(input.price));
  if (
    (input.title !== undefined && input.title !== row.title) ||
    (input.description !== undefined &&
      input.description !== row.description) ||
    (input.images !== undefined &&
      !sameImages(input.images, normalizeImages(row.images)))
  ) {
    const valid = publicContent({
      title: input.title ?? row.title,
      description: input.description ?? row.description,
      images: input.images ?? normalizeImages(row.images),
      price: input.price ?? Number(row.price),
    });
    if (valid.title !== row.title) listing.title = valid.title;
    if (valid.content !== row.description) listing.content = valid.content;
    if (!sameImages(valid.images, normalizeImages(row.images)))
      listing.images = valid.images;
  }
  for (const [k, v] of Object.entries(input.merchant ?? {})) {
    if (
      [
        "province",
        "city",
        "district",
        "white_images",
        "service_support",
        "express_way",
        "is_self_pickup",
      ].includes(k)
    )
      listing[k] = v;
    else patch[k] = v;
  }
  return { patch, listing };
}
export async function updateXianyuProduct(
  id: number,
  input: AdminAccountUpdateInput,
  actor?: number,
  gateway?: Gateway,
) {
  const existing = await readProduct(id);
  if (
    (input.version && input.version !== existing.updatedAt.toISOString()) ||
    (input.expectedRemoteUpdateTime !== undefined &&
      BigInt(input.expectedRemoteUpdateTime) !== existing.remoteUpdateTime)
  )
    throw stale();
  if ([24, 27].includes(input.merchant?.sp_biz_type ?? 0))
    throw new DomainError("READ_ONLY", "特殊类型仅支持查看", 409);
  const { patch, listing } = minimalPatch(existing, input);
  const publish =
    input.schedule !== undefined ||
    (input.status === ACCOUNT_STATUS.listed && existing.remoteStatus !== 22);
  const down =
    input.status === ACCOUNT_STATUS.unlisted && existing.remoteStatus === 22;
  const edit = Object.keys(patch).length > 0 || Object.keys(listing).length > 0;
  const attrs = input.attributes
    ? normalizeAccountAttributesForWrite(
        input.attributes,
        await listAttributeDefinitionsForUpdate(
          prisma,
          normalizeAccountAttributes(existing.attributes),
          CODM_GAME_KEY,
        ),
        normalizeAccountAttributes(existing.attributes),
      )
    : undefined;
  if (
    input.email !== undefined &&
    input.email !== existing.email &&
    input.email
  )
    await assertOptionalEmailForWrite(prisma, input.email, existing.id);
  if (existing.saleId && input.email)
    throw new DomainError("SOLD", "已成交商品不可绑定邮箱", 409);
  if (input.soldPrice !== undefined && !existing.saleId)
    throw new DomainError("SALE", "请先确认成交", 409);
  if (publish || down || edit) {
    if ((existing.saleId && !down) || (existing.saleId && edit))
      throw new DomainError("SOLD", "已成交商品只允许下架", 409);
    if (edit && (publish || down))
      throw new DomainError(
        "CONFLICT",
        "请先保存商品修改，确认生效后再上下架",
        409,
      );
    const sdk = gateway ?? configuredXianyuClient();
    const d = await preflight(existing, sdk);
    const shop = validShop(
      await sdk.shops(),
      existing.shopId,
      input.merchant?.service_support,
    );
    if (!d.publish_shop?.some((r) => r.user_name === shop.user_name))
      throw stale();
    const ps = d.publish_status ?? -1;
    if (publish) {
      if (
        await prisma.publicationRequest.findFirst({
          where: {
            productId: existing.productId,
            stage: { in: ["local", "ready", "publishing", "verify"] },
          },
        })
      )
        throw progressError("请从发布记录核实并继续原操作");
      if (
        ![2, 4, 5].includes(ps) ||
        ![21, 23, 31, 36].includes(d.product_status) ||
        !d.stock ||
        existing.review
      )
        throw new DomainError("PUBLISH", "请先核实状态、库存和成交情况", 409);
      await submit(
        existing,
        "publish",
        actor,
        () => sdk.publish(existing.productId, [shop.user_name], input.schedule),
        undefined,
        input.schedule,
      );
    } else if (down) {
      if (ps !== 3 || d.product_status !== 22) throw stale();
      await submit(existing, "downShelf", actor, () =>
        sdk.downShelf(existing.productId),
      );
    } else {
      if (
        ![1, 2, 3, 4, 5, 9].includes(ps) ||
        [33, -1].includes(d.product_status)
      )
        throw new DomainError("READ_ONLY", "当前状态不可编辑", 409);
      if (patch.channel_pv || patch.sp_biz_type || patch.channel_cat_id)
        await validateCategory(
          sdk,
          Number(patch.sp_biz_type ?? d.sp_biz_type),
          input.merchant?.channel_cat_id ?? d.channel_cat_id ?? "",
          patch.channel_pv ?? d.channel_pv,
        );
      if (Object.keys(listing).length)
        patch.publish_shop = [{ user_name: shop.user_name, ...listing }];
      const single = Object.keys(patch).length === 1;
      if (patch.stock === 0 && !single)
        throw new DomainError("STOCK", "库存清零请单独提交", 400);
      await submit(
        existing,
        "edit",
        actor,
        () =>
          single && patch.price !== undefined
            ? sdk.editPrice(existing.productId, Number(patch.price))
            : single && patch.stock !== undefined && Number(patch.stock) <= 9999
              ? sdk.inventory(existing.productId, Number(patch.stock))
              : sdk.patch(existing.productId, patch),
        patch,
      );
    }
  }
  if (
    [
      input.showInShop,
      input.ignored,
      attrs,
      input.costPrice,
      input.email,
      input.soldPrice,
      input.remark,
    ].some((v) => v !== undefined)
  ) {
    await prisma.$transaction(async (tx) => {
      const row = await lock(tx, existing.id);
      if (
        !edit &&
        !publish &&
        !down &&
        row.updatedAt.getTime() !== existing.updatedAt.getTime()
      )
        throw stale();
      if (row.saleId && input.email) throw stale();
      const serialNumber =
        input.showInShop &&
        !row.serialNumber &&
        row.remoteStatus === 22 &&
        row.publishStatus === 3 &&
        row.stock > 0 &&
        !row.saleId &&
        !row.protection
          ? await nextCodmSerial(tx)
          : undefined;
      await tx.productExtension.update({
        where: { id },
        data: {
          serialNumber,
          visibilityChosen: input.showInShop !== undefined ? true : undefined,
          showInShop: input.showInShop,
          ignored: input.ignored,
          remark: input.remark,
          attributes: attrs ? json(attrs) : undefined,
          costPrice:
            input.costPrice == null ? input.costPrice : cents(input.costPrice),
        },
      });
      if (input.email !== undefined)
        await changeEmail(
          tx,
          row.id,
          row.email,
          input.email,
          "编辑绑定",
          actor,
        );
      if (row.saleId && row.saleCost === null && input.costPrice != null) {
        await tx.productSale.update({
          where: { id: row.saleId },
          data: { cost: cents(input.costPrice) },
        });
        await record(tx, actor, "补录成交成本", id, {
          saleId: row.saleId,
          costPrice: input.costPrice,
        });
      }
      if (row.saleId && input.soldPrice !== undefined) {
        await tx.productSale.update({
          where: { id: row.saleId },
          data: {
            soldPrice: input.soldPrice === null ? null : cents(input.soldPrice),
          },
        });
        await record(tx, actor, "修改成交金额", id, {
          beforePrice: row.soldPrice === null ? null : Number(row.soldPrice),
          afterPrice: input.soldPrice,
        });
        if (row.soldAt && input.soldPrice !== null)
          await clearAlert(tx, "sale/" + id);
      }
      await record(tx, actor, "更新商品扩展字段", id, {
        before: productSnapshot(row),
        after: productSnapshot(
          await tx.xianyuProduct.findUniqueOrThrow({ where: { id } }),
        ),
      });
    });
  }
  return responseFor(id);
}
export async function restockAndPublish(
  id: number,
  version: string,
  actor: number,
  schedule?: string,
  gateway?: Gateway,
) {
  const row = await readProduct(id);
  if (
    row.updatedAt.toISOString() !== version ||
    row.stock !== 0 ||
    row.review ||
    row.saleId ||
    row.protection ||
    ![21, 23, 31, 36].includes(row.remoteStatus) ||
    ![2, 4, 5].includes(row.publishStatus ?? 0)
  )
    throw new DomainError("PUBLISH", "请先核实库存、状态和成交提醒", 409);
  const sdk = gateway ?? configuredXianyuClient();
  await updateXianyuProduct(
    id,
    { version, merchant: { stock: 1 } },
    actor,
    sdk,
  );
  const current = (await syncProductById(row.productId, "restock", sdk))
    .product;
  if (
    !current ||
    current.stock !== 1 ||
    current.syncState !== "synced" ||
    current.shopId !== row.shopId ||
    current.remoteStatus !== row.remoteStatus ||
    current.publishStatus !== row.publishStatus ||
    current.saleId ||
    current.review ||
    current.protection
  )
    throw new DomainError(
      "STOCK",
      "库存恢复已提交，请核对最新状态后再上架",
      409,
    );
  if (
    schedule &&
    Date.parse(schedule.replace(" ", "T") + "+08:00") <= Date.now()
  )
    throw new DomainError("SCHEDULE", "排期已过，请重新选择");
  return updateXianyuProduct(
    id,
    {
      version: current.updatedAt.toISOString(),
      status: ACCOUNT_STATUS.listed,
      schedule,
    },
    actor,
    sdk,
  );
}
export async function updateXianyuProductStatus(
  id: number,
  status: AccountWritableStatus,
  expectedRemoteUpdateTime?: number,
  actor?: number,
  gateway?: Gateway,
) {
  return updateXianyuProduct(
    id,
    { status, expectedRemoteUpdateTime },
    actor,
    gateway,
  );
}
export async function sellXianyuProduct(
  id: number,
  input: AdminAccountSellInput,
  actor?: number,
  gateway?: Gateway,
) {
  const down = await prisma.$transaction(async (tx) => {
    const row = await lock(tx, BigInt(id));
    if (input.version && input.version !== row.updatedAt.toISOString())
      throw stale();
    if (!row.saleId && (!input.soldAt || !input.saleSource))
      throw new DomainError("SALE", "请填写实际成交时间与来源", 400);
    if (row.saleId) {
      await tx.productSale.update({
        where: { id: row.saleId },
        data: {
          soldPrice: cents(input.soldPrice),
          soldAt: input.soldAt ? new Date(input.soldAt) : undefined,
          saleSource: input.saleSource,
          remark: input.remark,
        },
      });
      await record(tx, actor, "补录成交信息", id, {
        saleId: row.saleId,
        before: row.soldPrice?.toString() ?? null,
        after: input.soldPrice,
        oldTime: row.soldAt?.toISOString(),
        newTime: input.soldAt,
      });
      if (input.soldAt || row.soldAt) await clearAlert(tx, "sale/" + id);
      if (row.review === "history") {
        await tx.productSyncState.update({
          where: { id },
          data: { review: null },
        });
        await tx.migrationReview.updateMany({
          where: { localId: id },
          data: { resolvedAt: new Date() },
        });
        await clearAlert(tx, "history/" + id);
      }
      return false;
    }
    await confirm(tx, row, row.cycle, input, actor);
    await clearAlert(tx, "history/" + id);
    await tx.productSyncState.update({
      where: { id },
      data: { review: null, handled: row.cycle },
    });
    await tx.migrationReview.updateMany({
      where: { localId: id },
      data: { resolvedAt: new Date() },
    });
    if (row.remoteStatus === 22)
      await upsertAlert(tx, "urgent/" + id, {
        localId: row.id,
        productId: row.productId,
        message: "已成交但远端仍在售，请立即核对并下架",
      });
    return row.remoteStatus === 22;
  });
  if (down)
    try {
      await updateXianyuProduct(
        id,
        { status: ACCOUNT_STATUS.unlisted },
        actor,
        gateway,
      );
    } catch (e) {
      await writeSyncLog(prisma, {
        direction: "out",
        source: "sell",
        productId: (await readProduct(id)).productId,
        localId: id,
        action: "成交后下架未确认",
        result: "failed",
        message: e instanceof DomainError ? e.message : "请核实并重试下架",
      });
    }
  return responseFor(id);
}
export async function resolveReview(
  id: number,
  actor: number,
  action: "dismiss" | "revoke",
  reason: string,
  version: string,
) {
  await prisma.$transaction(async (tx) => {
    const row = await lock(tx, BigInt(id));
    if (row.updatedAt.toISOString() !== version) throw stale();
    if (action === "revoke") {
      if (!row.saleId || !reason.trim())
        throw new DomainError("SALE", "请选择有效成交并填写原因", 400);
      await tx.productSale.update({
        where: { id: row.saleId },
        data: { revokedAt: new Date(), revokedBy: actor, revokeReason: reason },
      });
      await tx.productSyncState.update({
        where: { id },
        data: {
          handled: row.cycle,
          review: null,
          ...(row.remoteStatus === 22 ? { protection: "revoked" } : {}),
        },
      });
      await clearAlerts(tx, ["sale/" + id, "urgent/" + id]);
    } else {
      await tx.productSyncState.update({
        where: { id },
        data: {
          review: null,
          ...(row.protection === "revoked" ? { protection: null } : {}),
        },
      });
      await clearAlert(tx, "review/" + id);
    }
    await tx.migrationReview.updateMany({
      where: { localId: id },
      data: { resolvedAt: new Date() },
    });
    await clearAlert(tx, "history/" + id);
    await record(tx, actor, action === "revoke" ? "撤销成交" : "核实商品", id, {
      reason,
      saleId: row.saleId,
    });
  });
  return responseFor(id);
}
export async function deleteXianyuProduct(
  id: number,
  actor?: number,
  gateway?: Gateway,
  version?: string,
) {
  const row = await readProduct(id);
  if (version && version !== row.updatedAt.toISOString()) throw stale();
  if (row.saleId || !canDeleteRemoteDraft(row.remoteStatus, row.publishStatus))
    throw new DomainError(
      "DELETE_NOT_SUPPORTED",
      "仅支持删除未成交的草稿或待发布商品",
      409,
    );
  const sdk = gateway ?? configuredXianyuClient();
  const d = await preflight(row, sdk);
  if (!canDeleteRemoteDraft(d.product_status, d.publish_status ?? null))
    throw stale();
  const shop = validShop(await sdk.shops(), row.shopId);
  if (!d.publish_shop?.some((r) => r.user_name === shop.user_name))
    throw stale();
  await submit(row, "delete", actor, () => sdk.deleteDraft(row.productId));
  await record(prisma, actor, "申请删除远端草稿", id, {
    productId: row.productId,
  });
  return { deleted: false, remoteDeleted: false, pending: true };
}
export async function restoreFields(
  actor: number,
  id: number,
  eventId: string,
  version: string,
  gateway?: Gateway,
) {
  const existing = await prisma.xianyuProduct.findUnique({ where: { id } });
  if (
    !existing ||
    existing.remoteStatus === XIANYU_REMOTE_STATUS.sold ||
    !!existing.saleId ||
    existing.updatedAt.toISOString() !== version
  ) {
    throw new DomainError("STALE", "商品已售或版本已变化，请刷新", 409);
  }
  const entry = await prisma.apiAudit.findFirst({
    where: { id: eventId, productId: id, result: "成功" },
  });
  const fields = entry && extractRecoverableFields(entry.detail);
  if (!fields) {
    throw new DomainError("INVALID_HISTORY", "该记录没有可恢复的公开字段", 409);
  }
  return updateXianyuProduct(id, fields, actor, gateway);
}

// ============================================================
// Periodic Sync, Webhook & Scheduler
// ============================================================

const settings = prisma.xianyuSync;
const tasks = prisma.xianyuTask;

type SyncOptions = Pick<
  XianyuSync,
  | "enabled"
  | "push"
  | "incremental"
  | "full"
  | "ai"
  | "autoShowInShop"
  | "minutes"
  | "retries"
>;

export async function syncSettings() {
  return (
    (await settings.findUnique({ where: { id: 1 } })) ?? {
      enabled: false,
      push: true,
      incremental: true,
      full: true,
      ai: true,
      autoShowInShop: false,
      minutes: 5,
      retries: 3,
      cursor: 0,
      fullDay: "",
    }
  );
}

export async function syncDetails(
  view: "alerts" | "allAlerts" | "verifying" | "failed" | "queue",
  page: number,
  limit: number,
) {
  const pagination = { skip: (page - 1) * limit, take: limit };
  if (view === "alerts" || view === "allAlerts") {
    const where = view === "alerts" ? { acknowledgedBy: null } : {};
    const [count, alerts] = await Promise.all([
      prisma.xianyuAlert.count({ where }),
      prisma.xianyuAlert.findMany({
        where,
        ...pagination,
        orderBy: [
          { acknowledgedBy: { sort: "asc", nulls: "first" } },
          { updatedAt: "desc" },
          { key: "asc" },
        ],
      }),
    ]);
    return {
      count,
      list: alerts.map((alert) => ({
        kind: "alert" as const,
        id: alert.key,
        productId: alert.productId,
        localId: alert.localId?.toString(),
        message: alert.message,
        acknowledged: alert.acknowledgedBy != null,
        updatedAt: alert.updatedAt.toISOString(),
      })),
    };
  }
  if (view === "verifying") {
    const where = { syncState: XIANYU_SYNC_STATE.verifying };
    const [count, products] = await Promise.all([
      prisma.xianyuProduct.count({ where }),
      prisma.xianyuProduct.findMany({
        where,
        ...pagination,
        orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
        select: {
          id: true,
          productId: true,
          updatedAt: true,
          title: true,
          syncExpected: true,
          syncMessage: true,
        },
      }),
    ]);
    return {
      count,
      list: products.map((product) => ({
        kind: "verifying" as const,
        id: String(product.id),
        localId: String(product.id),
        productId: product.productId,
        title: product.title,
        action: (product.syncExpected as Expected | null)?.action,
        message: product.syncMessage,
        updatedAt: product.updatedAt.toISOString(),
      })),
    };
  }
  const where = view === "failed" ? { state: "failed" } : {};
  const [count, records] = await Promise.all([
    tasks.count({ where }),
    tasks.findMany({
      where,
      ...pagination,
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
      select: {
        id: true,
        productId: true,
        source: true,
        state: true,
        attempts: true,
        message: true,
        updatedAt: true,
      },
    }),
  ]);
  return {
    count,
    list: records.map((task) => ({
      ...task,
      kind: "task" as const,
      updatedAt: task.updatedAt.toISOString(),
    })),
  };
}

async function syncMetrics() {
  const {
    enabled,
    push,
    incremental,
    full,
    ai,
    autoShowInShop,
    minutes,
    retries,
    cursor,
    fullDay,
  } = await syncSettings();
  const [failedCount, queued, verifyingCount] = await Promise.all([
    tasks.count({ where: { state: "failed" } }),
    tasks.count({ where: { state: "queued" } }),
    prisma.xianyuProduct.count({
      where: { syncState: XIANYU_SYNC_STATE.verifying },
    }),
  ]);
  return {
    options: {
      enabled,
      push,
      incremental,
      full,
      ai,
      autoShowInShop,
      minutes,
      retries,
    },
    writeEnabled: xianyuWriteEnabled(),
    cursor,
    fullDay,
    failedCount,
    queued,
    verifyingCount,
  };
}

export async function syncOverview() {
  const [metrics, count] = await Promise.all([syncMetrics(), unreadAlerts()]);
  return { ...metrics, alerts: { count } };
}

export async function syncDashboard() {
  const [metrics, alerts, history, errors] = await Promise.all([
    syncMetrics(),
    alertInbox(),
    tasks.findMany({ orderBy: { updatedAt: "desc" }, take: 60 }),
    tasks.findMany({
      where: { state: "failed" },
      orderBy: { updatedAt: "desc" },
      take: 50,
    }),
  ]);
  return { ...metrics, alerts, history, errors };
}

export async function saveSyncOptions(options: SyncOptions, actor?: number) {
  await prisma.$transaction(async (tx) => {
    await tx.xianyuSync.upsert({
      where: { id: 1 },
      create: { id: 1, ...options },
      update: { ...options, ...(!options.enabled ? { fullDay: "" } : {}) },
    });
    if (actor)
      await record(tx, actor, "修改同步设置", undefined, { ...options });
  });
}

export async function enqueueNotification(data: {
  productId: string;
  id: string;
  source: string;
  metadata?: unknown;
}) {
  return (
    (
      await tasks.createMany({
        data: [
          {
            ...data,
            metadata: data.metadata ? json(data.metadata) : undefined,
            due: new Date(),
          },
        ],
        skipDuplicates: true,
      })
    ).count === 1
  );
}

export async function retrySync(id: string, actor?: number) {
  await prisma.$transaction(async (tx) => {
    const retried = await tx.xianyuTask.updateMany({
      where: { id, state: "failed" },
      data: { state: "queued", due: new Date(), attempts: 0, message: null },
    });
    if (actor && retried.count)
      await record(tx, actor, "重试同步任务", undefined, { id });
  });
}

function beijingDay(seconds: number) {
  return new Date((seconds + 8 * 3600) * 1000).toISOString().slice(0, 10);
}

async function schedule(
  s: SyncOptions & { cursor: number; fullDay: string },
  manual?: "full" | "incremental",
) {
  const end = Math.floor(Date.now() / 1000);
  for (const source of ["full", "incremental"] as const) {
    if (
      manual
        ? manual !== source
        : !s[source] ||
          (source === "full"
            ? s.fullDay === beijingDay(end)
            : s.cursor + s.minutes * 60 > end)
    )
      continue;
    if (
      await tasks.findFirst({
        where: { source, state: { in: ["queued", "failed"] } },
      })
    )
      continue;
    await tasks.create({
      data: {
        source,
        due: new Date(),
        end,
        start:
          source === "full"
            ? null
            : Math.max(
                s.cursor ? s.cursor - 60 : end - s.minutes * 60,
                end - 179 * 86400,
              ),
      },
    });
  }

  // Enqueue any products still waiting for async write verification
  const verifyingProducts = await prisma.xianyuProduct.findMany({
    where: {
      syncState: XIANYU_SYNC_STATE.verifying,
      lastSyncedAt: { lt: new Date(Date.now() - 5000) },
    },
    select: { productId: true },
    take: 20,
  });
  if (verifyingProducts.length) {
    await tasks.createMany({
      data: verifyingProducts.map((p) => ({
        id: `verify-poll/${p.productId}/${Math.floor(Date.now() / 15000)}`,
        source: "verify",
        productId: p.productId,
        due: new Date(),
      })),
      skipDuplicates: true,
    });
  }
}

async function scan(t: XianyuTask, sdk: Gateway) {
  const end = t.end!;
  const windows =
    (t.metadata as { windows?: [number, number][] } | null)?.windows ?? [];
  const window = windows[0];
  if (t.source === "full" && t.page === 1 && !window) {
    await syncShops(sdk);
  }
  const result = await sdk.products(
    t.page,
    100,
    window ?? (t.start === null ? undefined : [t.start, end]),
  );
  if (result.count > 10000) {
    const [lo, hi] = window ?? [t.start ?? end - 179 * 86400, end];
    if (lo >= hi)
      throw new DomainError("LIMIT", "同秒商品超过一万条，请人工核查");
    const mid = Math.floor((lo + hi) / 2);
    await tasks.update({
      where: { id: t.id },
      data: {
        metadata: json({
          windows: [[lo, mid], [mid + 1, hi], ...windows.slice(1)],
        }),
        page: 1,
        due: new Date(),
        attempts: 0,
      },
    });
    return;
  }
  const range = window ?? (t.start === null ? null : ([t.start, end] as const));
  if (
    range &&
    result.list.some(
      (r) => r.update_time < range[0] || r.update_time > range[1],
    )
  )
    throw new DomainError(
      "WINDOW",
      "平台返回了时间窗口以外的数据，已停止推进游标",
    );
  const more = t.page * 100 < result.count;
  if (
    result.list.length <
      Math.min(100, Math.max(0, result.count - (t.page - 1) * 100)) ||
    (more && t.page >= 100)
  )
    throw new DomainError("LIMIT", "列表分页不完整，请缩小扫描范围");

  await prisma.$transaction(async (tx) => {
    const ids = result.list.map((p) => p.product_id);
    if (ids.length) {
      await tx.xianyuTask.createMany({
        data: ids.map((productId) => ({
          due: new Date(),
          source: t.source,
          metadata: json(result.list.find((r) => r.product_id === productId)!),
          id: `${t.id}/${productId}`,
          productId,
        })),
        skipDuplicates: true,
      });
    }
    if (more) {
      await tx.xianyuTask.update({
        where: { id: t.id },
        data: { page: { increment: 1 }, attempts: 0, due: new Date() },
      });
      return;
    }
    if (windows.length > 1) {
      await tx.xianyuTask.update({
        where: { id: t.id },
        data: {
          metadata: json({ windows: windows.slice(1) }),
          page: 1,
          due: new Date(),
          attempts: 0,
        },
      });
      return;
    }
    if (t.source === "full") {
      // Also enqueue all known non-deleted local products (covers >6 month items not in product/list)
      await tx.$executeRaw`
        INSERT INTO xianyu_tasks(id, source, product_id, updated_at, due)
        SELECT ${t.id}::text || '/' || product_id, 'full', product_id, now() AT TIME ZONE 'UTC', now() AT TIME ZONE 'UTC'
        FROM xianyu_products
        WHERE product_status <> -1
        ON CONFLICT DO NOTHING
      `;
      await tx.xianyuSync.upsert({
        where: { id: 1 },
        create: { id: 1, fullDay: beijingDay(end) },
        update: { fullDay: beijingDay(end) },
      });
    } else {
      await tx.xianyuSync.upsert({
        where: { id: 1 },
        create: { id: 1, cursor: end },
        update: { cursor: end },
      });
    }
    await tx.xianyuTask.update({
      where: { id: t.id },
      data: {
        state: "done",
        message: `已扫描列表 ${result.count} 件，详情逐件核对`,
      },
    });
    await writeSyncLog(tx, {
      direction: "in",
      source: t.source,
      action: t.source === "full" ? "全量列表扫描" : "增量列表扫描",
      result: "done",
      message: `已扫描 ${result.count} 件`,
      taskId: t.id,
    });
  }, TX_OPTIONS);
}

type EnrichNewProductFn = (product: {
  id: number;
  title: string;
  description: string;
}) => Promise<AccountAttributes | null>;

type RunSyncInput = {
  actor?: number;
  manual?: "incremental" | "full";
  pushOnly?: boolean;
  enrichNewProduct?: EnrichNewProductFn;
};

export async function runSync(input: RunSyncInput = {}, gateway?: Gateway) {
  const s = await syncSettings();
  // Manual scans are allowed even when automated cron is paused (for read-only initial sync)
  if (!input.manual && (!s.enabled || (input.pushOnly && !s.push))) {
    return 0;
  }

  // Ensure row id=1 exists so lease claiming works on fresh DB
  await settings.upsert({
    where: { id: 1 },
    create: { id: 1 },
    update: {},
  });

  const lease = randomUUID();
  const isManual = Boolean(input.manual);
  const maxBatch = isManual ? 100 : 40;
  const deadline = Date.now() + (isManual ? 90_000 : 25_000);
  const claimed = await settings.updateMany({
    where: {
      id: 1,
      OR: [{ lease: null }, { until: { lt: new Date() } }],
    },
    data: { lease, until: new Date(Date.now() + 150_000) },
  });
  if (!claimed.count) {
    if (input.manual)
      throw new DomainError("BUSY", "已有同步任务运行中，请稍后重试", 409);
    return 0;
  }

  try {
    const sdk = gateway ?? configuredXianyuClient();
    if (!input.pushOnly) await schedule(s, input.manual);
    if (input.manual && input.actor) {
      await record(prisma, input.actor, "发起手动同步", undefined, {
        mode: input.manual,
      });
    }

    let cachedShops: AuthorizedShop[] | undefined;
    let shopsSyncedOnce = false;
    let count = 0;

    while (count < maxBatch && Date.now() < deadline) {
      const current = await settings.findUnique({ where: { id: 1 } });
      if (!current || current.lease !== lease) break;
      if (!input.manual && !current.enabled) break;

      const batch = await tasks.findMany({
        where: {
          state: "queued",
          due: { lte: new Date() },
          source: input.pushOnly
            ? { equals: "push" }
            : !current.push
              ? { not: "push" }
              : undefined,
        },
        orderBy: [{ due: "asc" }, { createdAt: "asc" }],
        take: Math.min(20, maxBatch - count),
      });
      if (batch.length === 0) break;

      for (const t of batch) {
        if (count >= maxBatch || Date.now() >= deadline) break;
        if (t.source === "push" && !current.push) continue;

        try {
          if (t.productId) {
            if (!cachedShops) {
              cachedShops = await sdk.shops();
              await persistShops(cachedShops);
              shopsSyncedOnce = true;
            }
            const res = await syncProductById(
              t.productId,
              t.source,
              sdk,
              cachedShops,
              shopsSyncedOnce,
              (t.metadata ?? {}) as ListMeta,
            );
            let taskMessage = res.action;
            if (
              res.product &&
              !res.product.saleId &&
              res.product.remoteStatus === XIANYU_REMOTE_STATUS.listed &&
              !res.product.ignored &&
              current.ai &&
              input.enrichNewProduct &&
              (res.action === "已拉取新商品" ||
                (
                  await prisma.xianyuOperation.updateMany({
                    where: {
                      action: "enrich",
                      productId: t.productId,
                      result: "pending",
                    },
                    data: { result: "claimed" },
                  })
                ).count > 0)
            ) {
              try {
                const extracted = await input.enrichNewProduct({
                  id: Number(res.product.id),
                  title: res.product.title,
                  description: res.product.description,
                });
                if (extracted && Object.keys(extracted).length > 0) {
                  const enriched = await applyProductEnrichment(
                    Number(res.product.id),
                    extracted,
                    {
                      autoShowInShop: current.autoShowInShop,
                      requireAttributes: true,
                      overwriteAttributes: false,
                      source: "sync",
                    },
                  );
                  if (enriched.turnedOnShop) {
                    taskMessage = `已拉取新商品并自动上架前台（${enriched.serialNumber ?? ""}）`;
                  } else if (enriched.extractedCount > 0) {
                    taskMessage = `已拉取新商品并自动提取 ${enriched.extractedCount} 项属性`;
                  }
                }
                await prisma.xianyuOperation.updateMany({
                  where: {
                    action: "enrich",
                    productId: t.productId,
                    result: "claimed",
                  },
                  data: { result: "confirmed" },
                });
              } catch (aiError) {
                await prisma.xianyuOperation.updateMany({
                  where: {
                    action: "enrich",
                    productId: t.productId,
                    result: "claimed",
                  },
                  data: { result: "failed" },
                });
                const aiMsg =
                  aiError instanceof Error
                    ? aiError.message
                    : "自动 AI 属性提取失败";
                await writeSyncLog(prisma, {
                  direction: "system",
                  source: t.source,
                  action: "自动AI属性提取",
                  result: "failed",
                  message: aiMsg.slice(0, 300),
                  localId: res.product.id,
                  serialNumber: res.product.serialNumber,
                  productId: res.product.productId,
                  shopId: res.product.shopId,
                });
              }
            }
            await tasks.updateMany({
              where: { id: t.id, state: "queued" },
              data: { state: "done", message: taskMessage },
            });
            if (t.attempts > 0) {
              await clearAlert(prisma, `task/${t.id}`);
            }
          } else {
            await scan(t, sdk);
            shopsSyncedOnce = true;
            if (t.attempts > 0) {
              await clearAlert(prisma, `task/${t.id}`);
            }
          }
        } catch (e) {
          const rawCode =
            e && typeof e === "object" && "code" in e
              ? (e as { code?: unknown }).code
              : undefined;
          const code =
            typeof rawCode === "string" || typeof rawCode === "number"
              ? String(rawCode)
              : "";
          const message =
            e instanceof DomainError || e instanceof XianyuError
              ? e.message
              : code
                ? `同步异常（${code}），请稍后重试`
                : "同步异常，请稍后重试";
          const exhausted = t.attempts >= Math.min(3, current.retries);
          await tasks.updateMany({
            where: { id: t.id, state: "queued" },
            data: {
              state: exhausted ? "failed" : "queued",
              attempts: { increment: 1 },
              due: new Date(Date.now() + 30_000 * 2 ** t.attempts),
              message,
            },
          });
          await writeSyncLog(prisma, {
            direction: t.productId ? "in" : "system",
            source: t.source,
            action: t.productId ? "同步商品详情" : "列表扫描",
            result: "failed",
            message,
            productId: t.productId,
            taskId: t.id,
            attempt: t.attempts + 1,
          });
          if (exhausted) {
            await upsertAlert(prisma, `task/${t.id}`, {
              productId: t.productId,
              message: `同步任务重试耗尽：${message}`,
            });
          }
        }
        count++;
      }
    }
    return count;
  } finally {
    await settings.updateMany({
      where: { id: 1, lease },
      data: { lease: null },
    });
  }
}

export async function syncLogs(filters: {
  account?: string;
  shopId?: string;
  direction?: string;
  result?: string;
  from?: Date;
  to?: Date;
  page: number;
}) {
  const { account, shopId, direction, result, from, to, page } = filters;
  const where = {
    shopId,
    direction,
    result,
    createdAt: { gte: from, lt: to },
    ...(account
      ? {
          OR: [
            { localId: account },
            { serialNumber: { contains: account } },
            { productId: account },
          ],
        }
      : {}),
  };
  const [list, count] = await prisma.$transaction([
    prisma.xianyuSyncLog.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 30,
      skip: (page - 1) * 30,
    }),
    prisma.xianyuSyncLog.count({ where }),
  ]);
  return { list, count };
}

export async function systemSyncFailure(action: string, message?: string) {
  await prisma.xianyuSyncLog.create({
    data: {
      source: "system",
      direction: "system",
      action,
      result: "failed",
      message: message ?? null,
    },
  });
}

// ============================================================
// Batch AI Enrichment & Bulk Local Actions
// ============================================================

export type BatchEnrichScope = "pending_shop" | "missing_attrs" | "all_listed";

export type BatchEnrichTarget = {
  id: number;
  productId: string;
  title: string;
  price: number;
  showInShop: boolean;
  serialNumber: string | null;
  attributeCount: number;
};

function parseStoredAttributes(
  raw: Prisma.JsonValue | null,
): AccountAttributes {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {};
  }
  const result: AccountAttributes = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === "number" || (typeof v === "string" && v !== "")) {
      result[k] = v;
    }
  }
  return result;
}

export async function listBatchEnrichTargets(
  scope: BatchEnrichScope,
): Promise<{ total: number; items: BatchEnrichTarget[] }> {
  const rows = await prisma.xianyuProduct.findMany({
    where: {
      ignored: false,
      saleId: null,
      remoteStatus: XIANYU_REMOTE_STATUS.listed,
      ...(scope === "pending_shop" ? { showInShop: false } : {}),
    },
    select: {
      id: true,
      productId: true,
      title: true,
      price: true,
      showInShop: true,
      serialNumber: true,
      attributes: true,
    },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    take: 500,
  });

  const mapped: BatchEnrichTarget[] = [];
  for (const row of rows) {
    const attrs = parseStoredAttributes(row.attributes);
    const attributeCount = Object.keys(attrs).length;
    if (scope === "missing_attrs" && attributeCount > 0) {
      continue;
    }
    mapped.push({
      id: Number(row.id),
      productId: row.productId,
      title: row.title,
      price: Number(row.price),
      showInShop: row.showInShop,
      serialNumber: row.serialNumber,
      attributeCount,
    });
  }

  return { total: mapped.length, items: mapped };
}

export async function getProductTextForEnrichment(accountId: number) {
  const product = await prisma.xianyuProduct.findUnique({
    where: { id: BigInt(accountId) },
    select: {
      id: true,
      productId: true,
      title: true,
      description: true,
      remoteStatus: true,
      ignored: true,
      saleId: true,
      showInShop: true,
      serialNumber: true,
      attributes: true,
    },
  });
  if (!product) {
    throw new DomainError("NOT_FOUND", "商品不存在", 404);
  }
  return product;
}

export type ProductEnrichResult = {
  id: number;
  productId: string;
  title: string;
  showInShop: boolean;
  turnedOnShop: boolean;
  serialNumber: string | null;
  extractedCount: number;
  extractedLabels: string[];
  totalAttributeCount: number;
  status: "updated" | "skipped";
  skippedReason?: string;
};

export async function applyProductEnrichment(
  accountId: number,
  extractedAttributes: AccountAttributes,
  options: {
    autoShowInShop: boolean;
    requireAttributes: boolean;
    overwriteAttributes: boolean;
    source?: "batch" | "sync";
  },
  actor?: number,
): Promise<ProductEnrichResult> {
  return prisma.$transaction(async (tx) => {
    const product = await lock(tx, BigInt(accountId));
    if (!product) {
      throw new DomainError("NOT_FOUND", "商品不存在", 404);
    }

    const existingAttrs = parseStoredAttributes(product.attributes);
    const definitions = await listAttributeDefinitionsForUpdate(
      tx,
      existingAttrs,
      DEFAULT_GAME_KEY,
    );
    const normalizedExtracted = normalizeAccountAttributesForWrite(
      extractedAttributes,
      definitions,
      existingAttrs,
    );

    const nextAttrs: AccountAttributes = { ...existingAttrs };
    let attrsChanged = false;
    for (const [key, value] of Object.entries(normalizedExtracted)) {
      if (options.overwriteAttributes || existingAttrs[key] === undefined) {
        if (nextAttrs[key] !== value) {
          nextAttrs[key] = value;
          attrsChanged = true;
        }
      }
    }

    const defByKey = new Map(definitions.map((d) => [d.attrKey, d]));
    const extractedLabels = Object.entries(normalizedExtracted).map(
      ([key, value]) => {
        const def = defByKey.get(key);
        if (!def) return `${key}: ${value}`;
        if (def.type === "select") {
          const opt = def.options.find((o) => o.value === String(value));
          return `${def.label}: ${opt?.label ?? value}`;
        }
        return `${def.label}: ${value}${def.unit ? def.unit : ""}`;
      },
    );

    const totalAttributeCount = Object.keys(nextAttrs).length;
    const hasAttributes = totalAttributeCount > 0;
    const eligibleForShop =
      product.remoteStatus === XIANYU_REMOTE_STATUS.listed &&
      !product.ignored &&
      product.saleId == null;

    const willTurnOnShop =
      options.autoShowInShop &&
      !(
        await tx.productExtension.findUniqueOrThrow({
          where: { id: product.id },
        })
      ).visibilityChosen &&
      !product.showInShop &&
      eligibleForShop &&
      (!options.requireAttributes || hasAttributes);

    const nextShowInShop = willTurnOnShop ? true : product.showInShop;
    const serialNumber =
      nextShowInShop && !product.serialNumber
        ? await nextCodmSerial(tx)
        : product.serialNumber;

    let skippedReason: string | undefined;
    if (options.autoShowInShop && !product.showInShop && !willTurnOnShop) {
      if (!eligibleForShop) {
        skippedReason = "商品非在售或已忽略，无法上架前台";
      } else if (options.requireAttributes && !hasAttributes) {
        skippedReason = "未提取到游戏属性，已跳过自动上架前台";
      }
    }

    const changed = attrsChanged || willTurnOnShop;
    const extension = changed
      ? await tx.productExtension.update({
          where: { id: product.id },
          data: {
            ...(attrsChanged ? { attributes: nextAttrs } : {}),
            ...(willTurnOnShop ? { showInShop: true, serialNumber } : {}),
          },
        })
      : product;

    const updated = {
      ...product,
      showInShop: extension.showInShop,
      serialNumber: extension.serialNumber,
    };
    if (changed && options.source === "sync") {
      await writeSyncLog(tx, {
        direction: "system",
        source: "sync",
        action: willTurnOnShop ? "自动提取属性并上架前台" : "自动AI属性提取",
        result: "done",
        message:
          extractedLabels.length > 0 ? extractedLabels.join("、") : undefined,
        localId: updated.id,
        serialNumber: updated.serialNumber,
        productId: updated.productId,
        shopId: updated.shopId,
      });
    } else if (changed && actor) {
      await record(
        tx,
        actor,
        willTurnOnShop ? "批量提取属性并上架前台" : "批量提取属性",
        Number(updated.id),
        {
          productId: updated.productId,
          serialNumber: updated.serialNumber,
          extractedCount: extractedLabels.length,
        },
      );
    }

    return {
      id: Number(updated.id),
      productId: updated.productId,
      title: updated.title,
      showInShop: updated.showInShop,
      turnedOnShop: willTurnOnShop,
      serialNumber: updated.serialNumber,
      extractedCount: Object.keys(normalizedExtracted).length,
      extractedLabels,
      totalAttributeCount,
      status: changed ? "updated" : "skipped",
      skippedReason,
    };
  }, TX_OPTIONS);
}

export type BulkLocalOperation =
  | "show_in_shop"
  | "hide_from_shop"
  | "ignore"
  | "unignore";

export async function bulkUpdateProductsLocal(
  accountIds: number[],
  operation: BulkLocalOperation,
  actor?: number,
): Promise<{ updatedCount: number; skippedCount: number }> {
  const uniqueIds = [
    ...new Set(accountIds.filter((n) => Number.isInteger(n) && n > 0)),
  ];
  if (uniqueIds.length === 0) {
    return { updatedCount: 0, skippedCount: 0 };
  }

  return prisma.$transaction(async (tx) => {
    const rows = await tx.xianyuProduct.findMany({
      where: { id: { in: uniqueIds.map((id) => BigInt(id)) } },
      select: {
        id: true,
        remoteStatus: true,
        ignored: true,
        saleId: true,
        showInShop: true,
        serialNumber: true,
      },
    });

    let updatedCount = 0;
    let skippedCount = 0;

    if (operation === "show_in_shop") {
      for (const row of rows) {
        const eligible =
          row.remoteStatus === XIANYU_REMOTE_STATUS.listed &&
          !row.ignored &&
          row.saleId == null;
        if (!eligible || row.showInShop) {
          skippedCount += 1;
          continue;
        }
        const serialNumber = row.serialNumber ?? (await nextCodmSerial(tx));
        await tx.productExtension.update({
          where: { id: row.id },
          data: { showInShop: true, serialNumber, visibilityChosen: true },
        });
        updatedCount += 1;
      }
    } else if (operation === "hide_from_shop") {
      const targetIds = rows.filter((r) => r.showInShop).map((r) => r.id);
      if (targetIds.length > 0) {
        const res = await tx.productExtension.updateMany({
          where: { id: { in: targetIds } },
          data: { showInShop: false, visibilityChosen: true },
        });
        updatedCount = res.count;
      }
      skippedCount = rows.length - updatedCount;
    } else if (operation === "ignore") {
      const targetIds = rows.filter((r) => !r.ignored).map((r) => r.id);
      if (targetIds.length > 0) {
        const res = await tx.productExtension.updateMany({
          where: { id: { in: targetIds } },
          data: { ignored: true },
        });
        updatedCount = res.count;
      }
      skippedCount = rows.length - updatedCount;
    } else if (operation === "unignore") {
      const targetIds = rows.filter((r) => r.ignored).map((r) => r.id);
      if (targetIds.length > 0) {
        const res = await tx.productExtension.updateMany({
          where: { id: { in: targetIds } },
          data: { ignored: false },
        });
        updatedCount = res.count;
      }
      skippedCount = rows.length - updatedCount;
    }

    if (actor && updatedCount > 0) {
      await record(tx, actor, `批量操作:${operation}`, undefined, {
        count: updatedCount,
        skippedCount,
      });
    }

    return { updatedCount, skippedCount };
  }, TX_OPTIONS);
}

export async function inspectMirror(
  id: number,
  live = false,
  snapshot?: string,
  gateway?: Gateway,
) {
  const row = await readProduct(id);
  const localId = row.id;
  const [
    history,
    stored,
    listings,
    sales,
    operations,
    remote,
    mirror,
    emails,
    review,
  ] = await Promise.all([
    prisma.productSnapshot.findMany({
      where: { localId },
      orderBy: { observedAt: "desc" },
      select: { id: true, source: true, observedAt: true },
    }),
    prisma.productSnapshot.findFirst({
      where: { localId, id: snapshot ?? row.snapshotId ?? "" },
    }),
    prisma.productListing.findMany({
      where: { localId },
      orderBy: { position: "asc" },
    }),
    prisma.productSale.findMany({
      where: { localId },
      orderBy: { confirmedAt: "desc" },
    }),
    prisma.xianyuOperation.findMany({
      where: { productId: row.productId },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
    live
      ? (gateway ?? configuredXianyuClient()).detail(row.productId, {
          title: row.title,
          price: Number(cents(Number(row.price))),
          stock: row.stock,
        })
      : null,
    prisma.xianyuMirror.findUnique({ where: { id: localId } }),
    prisma.productEmailHistory.findMany({
      where: { localId },
      orderBy: { createdAt: "desc" },
    }),
    prisma.migrationReview.findUnique({ where: { localId } }),
  ]);
  const local = stored ? parseExact(stored.payloadText) : {};
  const current = remote ? parseExact(rawDetail(remote)) : null;
  const fields = current
    ? [...new Set([...Object.keys(local), ...Object.keys(current)])].filter(
        (key) => stable(local[key]) !== stable(current[key]),
      )
    : [];
  return JSON.parse(
    JSON.stringify(
      {
        id,
        productId: row.productId,
        version: row.updatedAt.toISOString(),
        history,
        stored: stored?.payloadText,
        listings,
        sales,
        operations,
        publication: await prisma.publicationRequest.findUnique({
          where: { productId: row.productId },
          select: { snapshot: true, stage: true, createdAt: true },
        }),
        fields,
        mirror,
        emails,
        review,
        differences: fields.map((key) => ({
          key,
          before: local[key],
          after: current?.[key],
        })),
        remote: remote ? rawDetail(remote) : null,
        digest: remote ? hash(remote) : null,
      },
      (_k, v) => (typeof v === "bigint" ? String(v) : v),
    ),
  );
}
export async function applyMirrorBatch(
  items: { id: number; version: string; digest: string }[],
  action: "repair" | "publish" | "down" | "price",
  actor: number,
  price?: number,
  gateway?: Gateway,
) {
  const sdk = gateway ?? configuredXianyuClient();
  if (new Set(items.map((r) => r.id)).size !== items.length) throw stale();
  const checked = [];
  for (const item of items) {
    const row = await readProduct(item.id);
    if (
      row.updatedAt.toISOString() !== item.version ||
      hash(
        await sdk.detail(row.productId, {
          title: row.title,
          price: Number(cents(Number(row.price))),
          stock: row.stock,
        }),
      ) !== item.digest
    )
      throw stale();
    checked.push({ ...item, productId: row.productId });
  }
  const results = [];
  for (const item of checked) {
    try {
      if (action === "repair")
        await syncProductById(
          item.productId,
          "repair",
          sdk,
          undefined,
          false,
          {},
          item.digest,
          item.version,
        );
      else
        await updateXianyuProduct(
          item.id,
          {
            version: item.version,
            ...(action === "price"
              ? { price }
              : { status: action === "publish" ? 1 : 2 }),
          },
          actor,
          sdk,
        );
      results.push({
        id: item.id,
        message: action === "repair" ? "已核对" : "已提交，请核对生效状态",
      });
    } catch (error) {
      results.push({
        id: item.id,
        message:
          error instanceof DomainError
            ? error.message
            : "未完成，请核对同步日志",
      });
    }
  }
  return results;
}
