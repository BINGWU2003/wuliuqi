import { randomUUID } from "node:crypto";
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
  publicContent,
  XianyuError,
  type ProductDetail,
} from "@wuliuqi/xianyu";
import {
  assertOptionalEmailForWrite,
  DomainError,
  listAttributeDefinitionsForGame,
  listAttributeDefinitionsForUpdate,
  nextCodmSerial,
  normalizeAccountAttributesForWrite,
  releaseEmailBindStatus,
  syncEmailBindStatusFromProducts,
} from "./admin";
import { configuredXianyuClient, remoteFields } from "./gateway";
import {
  alertInbox,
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

type SyncExpected = {
  action: "create" | "publish" | "edit" | "editPrice" | "downShelf" | "sell";
  title?: string;
  description?: string;
  images?: string[];
  priceCents?: number;
  targetStatus?: number;
  requestedAt: number;
};

const CODM_GAME_KEY: GameKey = DEFAULT_GAME_KEY;
const VERIFY_TIMEOUT_MS = 120_000;
const TX_OPTIONS = { maxWait: 10_000, timeout: 30_000 } as const;

export const xianyuWriteEnabled = () =>
  process.env.XIANYU_WRITE_ENABLED === "true";

function parseExpected(value: Prisma.JsonValue | null): SyncExpected | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.action !== "string" || typeof raw.requestedAt !== "number") {
    return null;
  }
  return raw as unknown as SyncExpected;
}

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

function isExpectedConverged(
  expected: SyncExpected,
  remote: {
    title: string;
    description: string;
    images: string[];
    priceCents: number;
    status: number;
    publishStatus: number | null;
    itemId: string | null;
  },
): boolean {
  if (
    remote.status === XIANYU_REMOTE_STATUS.sold ||
    remote.status === XIANYU_REMOTE_STATUS.deleted
  ) {
    return true;
  }

  if (expected.action === "downShelf" || expected.action === "sell") {
    return remote.status !== XIANYU_REMOTE_STATUS.listed;
  }

  if (expected.action === "publish") {
    if (
      remote.status !== XIANYU_REMOTE_STATUS.listed ||
      (remote.publishStatus !== null && remote.publishStatus !== 3) ||
      !remote.itemId
    ) {
      return false;
    }
  }

  if (
    expected.priceCents !== undefined &&
    remote.priceCents !== expected.priceCents
  ) {
    return false;
  }
  if (expected.title !== undefined && remote.title !== expected.title) {
    return false;
  }
  if (
    expected.description !== undefined &&
    remote.description !== expected.description
  ) {
    return false;
  }
  if (
    expected.images !== undefined &&
    !sameImages(remote.images, expected.images)
  ) {
    return false;
  }
  return true;
}

export async function syncShops(gateway?: Gateway) {
  const sdk = gateway ?? configuredXianyuClient();
  const shops = await sdk.shops();

  for (const shop of shops) {
    const info = {
      username: shop.user_name,
      name: shop.shop_name || shop.user_name,
      valid: shop.is_valid,
    };
    await prisma.xianyuShop.upsert({
      where: { id: shop.authorize_id },
      create: { id: shop.authorize_id, ...info },
      update: info,
    });
  }

  return listLocalShops();
}

export async function listLocalShops() {
  const [shops, templates, counts] = await Promise.all([
    prisma.xianyuShop.findMany({
      orderBy: [{ valid: "desc" }, { name: "asc" }],
    }),
    prisma.xianyuPublishTemplate.findMany({
      select: { shopId: true, productId: true },
    }),
    prisma.xianyuProduct.groupBy({
      by: ["shopId"],
      where: { ignored: false },
      _count: { _all: true },
    }),
  ]);

  const templateMap = new Map(templates.map((t) => [t.shopId, t.productId]));
  const countMap = new Map(counts.map((c) => [c.shopId, c._count._all]));

  return shops.map((shop) => ({
    id: shop.id,
    username: shop.username,
    name: shop.name,
    valid: shop.valid,
    updatedAt: shop.updatedAt.toISOString(),
    templateProductId: templateMap.get(shop.id) ?? null,
    productCount: countMap.get(shop.id) ?? 0,
  }));
}

export const listPublishTemplates = () =>
  prisma.xianyuPublishTemplate.findMany({
    select: { shopId: true, productId: true },
  });

export async function savePublishTemplate(
  productId: string,
  shopId: string,
  updated?: number,
  gateway?: Gateway,
) {
  const sdk = gateway ?? configuredXianyuClient();
  const [product, shops] = await Promise.all([
    sdk.detail(productId),
    sdk.shops(),
  ]);
  if (updated !== undefined && product.update_time !== updated)
    throw new DomainError("STALE_LISTING", "商品已更新，请先刷新商品详情", 409);
  const shop = shops.find((s) => s.authorize_id === shopId && s.is_valid);
  const profile =
    shop &&
    profileFromDetail(
      {
        ...product,
        publish_shop: product.publish_shop?.filter(
          (row) => row.user_name === shop.user_name,
        ),
      },
      shops,
    );
  if (!profile)
    throw new DomainError(
      "PROFILE",
      "店铺授权、类目或发货地区无效，请选择其他同店商品保存模板",
      409,
    );
  const info = {
    username: shop.user_name,
    name: shop.shop_name || shop.user_name,
    valid: shop.is_valid,
  };
  await prisma.$transaction([
    prisma.xianyuShop.upsert({
      where: { id: shopId },
      create: { id: shopId, ...info },
      update: info,
    }),
    prisma.xianyuPublishTemplate.upsert({
      where: { shopId },
      create: { shopId, productId, profile },
      update: { productId, profile },
    }),
  ]);
}

export async function getShopPublishOptions(gateway?: Gateway) {
  let shops = await listLocalShops();
  if (shops.length === 0 && gateway) {
    shops = await syncShops(gateway);
  }
  return {
    writeEnabled: xianyuWriteEnabled(),
    shops: shops.map((s) => ({
      id: s.id,
      name: s.name,
      username: s.username,
      valid: s.valid,
      hasTemplate: !!s.templateProductId,
      templateProductId: s.templateProductId,
    })),
  };
}

async function resolveProfileForShop(shopId: string) {
  const row = await prisma.xianyuPublishTemplate.findUnique({
    where: { shopId },
  });
  const parsed = publicationProfile.safeParse(row?.profile);
  if (
    !parsed.success ||
    parsed.data.shops.length !== 1 ||
    parsed.data.shops[0]?.authorize_id !== shopId
  ) {
    throw new DomainError(
      "PROFILE",
      "请先在「店铺管理」或商品列表中为该店铺保存有效发布模板",
      409,
    );
  }
  return parsed.data;
}

function buildXianyuUrl(itemId: string | null) {
  return itemId ? `https://www.goofish.com/item?id=${itemId}` : null;
}

function extractItemId(
  row?: NonNullable<ProductDetail["publish_shop"]>[number],
): string | null {
  const raw = row?.item_id;
  if (raw === null || raw === undefined || raw === 0 || raw === "0")
    return null;
  return String(raw);
}

async function resolveShopForDetail(
  detail: ProductDetail,
  sdk: Gateway,
  cachedShops?: AuthorizedShop[],
): Promise<{
  shop: { id: string; username: string; name: string; valid: boolean };
  row: NonNullable<ProductDetail["publish_shop"]>[number];
} | null> {
  const rows = detail.publish_shop ?? [];
  if (rows.length === 0) return null;
  if (rows.length > 1) {
    throw new DomainError(
      "MULTI_SHOP",
      `闲管家商品 ${detail.product_id} 关联了多个店铺，暂不自动接管`,
      409,
    );
  }
  const row = rows[0]!;
  const shops = cachedShops ?? (await sdk.shops());
  const remoteShop = shops.find((s) => s.user_name === row.user_name);
  if (remoteShop) {
    return {
      shop: {
        id: remoteShop.authorize_id,
        username: remoteShop.user_name,
        name: remoteShop.shop_name || remoteShop.user_name,
        valid: remoteShop.is_valid,
      },
      row,
    };
  }
  const localShop = await prisma.xianyuShop.findFirst({
    where: { username: row.user_name },
  });
  if (localShop) {
    return {
      shop: {
        id: localShop.id,
        username: localShop.username,
        name: localShop.name,
        valid: localShop.valid,
      },
      row,
    };
  }
  return null;
}

export async function syncProductById(
  productId: string,
  source = "sync",
  gateway?: Gateway,
  cachedShops?: AuthorizedShop[],
  shopSynced = false,
): Promise<{ action: string; product: XianyuProduct | null }> {
  const sdk = gateway ?? configuredXianyuClient();
  const detail = await sdk.detail(productId);
  const existing = await prisma.xianyuProduct.findUnique({
    where: { productId },
    include: { shop: true },
  });

  // Explicitly deleted on Xianyu
  if (detail.product_status === XIANYU_REMOTE_STATUS.deleted) {
    if (!existing) {
      return { action: "跳过已删除远端商品", product: null };
    }
    const updated = await prisma.$transaction(async (tx) => {
      const next = await tx.xianyuProduct.update({
        where: { id: existing.id },
        data: {
          remoteStatus: XIANYU_REMOTE_STATUS.deleted,
          publishStatus: detail.publish_status ?? existing.publishStatus,
          remoteUpdateTime: BigInt(detail.update_time),
          showInShop: false,
          syncState: XIANYU_SYNC_STATE.synced,
          syncExpected: Prisma.DbNull,
          syncMessage: null,
          lastSyncedAt: new Date(),
        },
      });
      await clearAlerts(tx, [`urgent/${existing.id}`, `sync/${existing.id}`]);
      if (existing.soldAt === null) {
        await upsertAlert(tx, `deleted/${existing.id}`, {
          productId,
          localId: existing.id,
          message: "商品已在闲鱼删除，已自动停止前台展示",
        });
      }
      if (existing.remoteStatus !== XIANYU_REMOTE_STATUS.deleted) {
        await writeSyncLog(tx, {
          direction: "in",
          source,
          action: "远端删除",
          result: "done",
          localId: existing.id,
          serialNumber: existing.serialNumber,
          productId,
          shopId: existing.shopId,
          changes: {
            before: { remoteStatus: existing.remoteStatus },
            after: { remoteStatus: XIANYU_REMOTE_STATUS.deleted },
          },
        });
      }
      return next;
    }, TX_OPTIONS);
    return { action: "已同步远端删除状态", product: updated };
  }

  let resolved: Awaited<ReturnType<typeof resolveShopForDetail>>;
  try {
    resolved = await resolveShopForDetail(detail, sdk, cachedShops);
  } catch (error) {
    if (error instanceof DomainError && error.code === "MULTI_SHOP") {
      await upsertAlert(prisma, `multi-shop/${productId}`, {
        productId,
        localId: existing?.id ?? null,
        message: error.message,
      });
      await writeSyncLog(prisma, {
        direction: "in",
        source,
        action: "跳过多店商品",
        result: "failed",
        message: error.message,
        localId: existing?.id ?? null,
        productId,
      });
      return { action: "跳过多店商品", product: existing };
    }
    throw error;
  }

  if (!resolved) {
    return { action: "未匹配授权店铺", product: existing };
  }

  const { shop, row } = resolved;
  const fields = remoteFields(detail, row);
  const itemId = extractItemId(row);
  const priceNumber = Number((fields.priceCents / 100).toFixed(2));
  const xianyuUrl = buildXianyuUrl(itemId) ?? existing?.xianyuUrl ?? null;

  // Check if an in-flight outbound write is still verifying
  if (existing && existing.syncState === XIANYU_SYNC_STATE.verifying) {
    const expected = parseExpected(existing.syncExpected);
    if (expected) {
      const converged = isExpectedConverged(expected, {
        title: fields.title,
        description: fields.description,
        images: fields.images,
        priceCents: fields.priceCents,
        status: fields.status,
        publishStatus: detail.publish_status ?? null,
        itemId,
      });

      if (!converged && Date.now() - expected.requestedAt < VERIFY_TIMEOUT_MS) {
        await prisma.xianyuProduct.update({
          where: { id: existing.id },
          data: { lastSyncedAt: new Date() },
        });
        return { action: "等待闲鱼异步生效确认", product: existing };
      }

      if (!converged) {
        // Timed out: accept remote truth and mark failed so admin can inspect
        const updated = await prisma.$transaction(async (tx) => {
          const next = await applyRemoteSnapshot(tx, {
            existing,
            shop,
            shopSynced,
            productId,
            itemId,
            xianyuUrl,
            fields,
            priceNumber,
            detail,
            syncState: XIANYU_SYNC_STATE.failed,
            syncMessage: "闲鱼异步确认超时，已回读远端最新状态，请核对",
            source,
          });
          await upsertAlert(tx, `sync/${existing.id}`, {
            productId,
            localId: existing.id,
            message: "闲鱼异步确认超时，已回读远端最新状态，请核对",
          });
          await writeSyncLog(tx, {
            direction: "out",
            source,
            action: "写入回查超时",
            result: "failed",
            message: "闲鱼异步确认超时，已回读远端最新状态",
            localId: existing.id,
            serialNumber: existing.serialNumber,
            productId,
            shopId: shop.id,
          });
          return next;
        }, TX_OPTIONS);
        return { action: "回查超时已回读远端", product: updated };
      }
    }
  }

  const result = await prisma.$transaction(async (tx) => {
    const wasVerifying = existing?.syncState === XIANYU_SYNC_STATE.verifying;
    const next = await applyRemoteSnapshot(tx, {
      existing,
      shop,
      shopSynced,
      productId,
      itemId,
      xianyuUrl,
      fields,
      priceNumber,
      detail,
      syncState: XIANYU_SYNC_STATE.synced,
      syncMessage: null,
      source,
    });
    if (wasVerifying) {
      await clearAlert(tx, `sync/${next.id}`);
      await writeSyncLog(tx, {
        direction: "out",
        source,
        action: "写入确认生效",
        result: "done",
        localId: next.id,
        serialNumber: next.serialNumber,
        productId,
        shopId: shop.id,
      });
    }
    return next;
  }, TX_OPTIONS);

  return {
    action: existing ? "已同步商品详情" : "已拉取新商品",
    product: result,
  };
}

async function applyRemoteSnapshot(
  tx: Tx,
  params: {
    existing: (XianyuProduct & { shop?: { name: string } }) | null;
    shop: { id: string; username: string; name: string; valid: boolean };
    shopSynced?: boolean;
    productId: string;
    itemId: string | null;
    xianyuUrl: string | null;
    fields: ReturnType<typeof remoteFields>;
    priceNumber: number;
    detail: ProductDetail;
    syncState: string;
    syncMessage: string | null;
    source: string;
  },
): Promise<XianyuProduct> {
  const {
    existing,
    shop,
    shopSynced,
    productId,
    itemId,
    xianyuUrl,
    fields,
    priceNumber,
    detail,
    syncState,
    syncMessage,
    source,
  } = params;

  if (!shopSynced) {
    await tx.xianyuShop.upsert({
      where: { id: shop.id },
      create: shop,
      update: { username: shop.username, name: shop.name, valid: shop.valid },
    });
  }

  const isRemoteSold = fields.status === XIANYU_REMOTE_STATUS.sold;
  const isRemoteSoldOut = fields.status === XIANYU_REMOTE_STATUS.soldOut;
  const isRemoteListed = fields.status === XIANYU_REMOTE_STATUS.listed;
  const alreadySoldLocally =
    existing?.soldAt !== null && existing?.soldAt !== undefined;

  let nextShowInShop = existing?.showInShop ?? false;
  if (!isRemoteListed || alreadySoldLocally) {
    nextShowInShop = false;
  }

  let nextEmail = existing?.email ?? null;
  let releasedEmail: string | null = null;
  if (isRemoteSold && nextEmail) {
    releasedEmail = nextEmail;
    nextEmail = null;
  }

  const nextSoldAt = isRemoteSold
    ? (existing?.soldAt ?? new Date())
    : (existing?.soldAt ?? null);

  const remoteChanged =
    !existing ||
    existing.shopId !== shop.id ||
    existing.itemId !== itemId ||
    existing.title !== fields.title ||
    existing.description !== fields.description ||
    !sameImages(normalizeImages(existing.images), fields.images) ||
    Math.round(Number(existing.price) * 100) !== fields.priceCents ||
    existing.remoteStatus !== fields.status ||
    existing.publishStatus !== (detail.publish_status ?? null) ||
    existing.stock !== detail.stock ||
    existing.remoteUpdateTime !== BigInt(detail.update_time);

  const recordData = {
    shopId: shop.id,
    itemId,
    title: fields.title,
    description: fields.description,
    images: fields.images,
    price: priceNumber,
    xianyuUrl,
    remoteStatus: fields.status,
    publishStatus: detail.publish_status ?? null,
    stock: detail.stock,
    remoteUpdateTime: BigInt(detail.update_time),
    syncState,
    syncMessage,
    syncExpected: Prisma.DbNull,
    lastSyncedAt: new Date(),
    showInShop: nextShowInShop,
    email: nextEmail,
    soldAt: nextSoldAt,
  };

  const saved = existing
    ? await tx.xianyuProduct.update({
        where: { id: existing.id },
        data: recordData,
      })
    : await tx.xianyuProduct.create({
        data: {
          productId,
          ...recordData,
          showInShop: false,
          ignored: false,
        },
      });

  if (releasedEmail) {
    await releaseEmailBindStatus(tx, releasedEmail, CODM_GAME_KEY);
  }

  // Manage alerts cleanly in application code (skip redundant clears for brand-new normal items)
  if (isRemoteSold) {
    if (existing) {
      await clearAlerts(tx, [`soldout/${saved.id}`, `urgent/${saved.id}`]);
    }
    if (saved.soldPrice === null) {
      await upsertAlert(tx, `sale/${saved.id}`, {
        productId,
        localId: saved.id,
        message: "商品已在闲鱼售出，请补充实际成交价以计入利润",
      });
    }
  } else if (isRemoteSoldOut) {
    await upsertAlert(tx, `soldout/${saved.id}`, {
      productId,
      localId: saved.id,
      message: "闲鱼商品已售罄，已自动隐藏前台展示，请核实成交状态",
    });
  } else if (isRemoteListed) {
    if (existing) {
      await clearAlerts(tx, [`soldout/${saved.id}`, `deleted/${saved.id}`]);
    }
    if (alreadySoldLocally) {
      await upsertAlert(tx, `urgent/${saved.id}`, {
        productId,
        localId: saved.id,
        message: "已售商品在闲鱼仍处于在售状态，请立即下架",
      });
    }
  } else if (existing) {
    const toClear = [`soldout/${saved.id}`];
    if (alreadySoldLocally) toClear.push(`urgent/${saved.id}`);
    await clearAlerts(tx, toClear);
  }

  if (remoteChanged) {
    await writeSyncLog(tx, {
      direction: "in",
      source,
      action: existing ? "同步闲鱼变更" : "拉取闲鱼商品",
      result: "done",
      localId: saved.id,
      serialNumber: saved.serialNumber,
      productId,
      shopId: shop.id,
      changes: existing
        ? {
            before: {
              title: existing.title,
              price: Number(existing.price),
              remoteStatus: existing.remoteStatus,
            },
            after: {
              title: saved.title,
              price: Number(saved.price),
              remoteStatus: saved.remoteStatus,
            },
          }
        : {
            after: {
              title: saved.title,
              price: Number(saved.price),
              remoteStatus: saved.remoteStatus,
            },
          },
    });
  }

  return saved;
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

export async function createXianyuProduct(
  input: AdminAccountCreateInput,
  actor?: number,
  gateway?: Gateway,
): Promise<AdminAccount> {
  if (!xianyuWriteEnabled()) {
    throw new DomainError(
      "DISABLED",
      "闲鱼写入未启用（请配置 XIANYU_WRITE_ENABLED=true）",
      409,
    );
  }

  const content = publicContent({
    title: input.title,
    description: input.description,
    images: input.images,
    price: input.price,
  });

  const profile = await resolveProfileForShop(input.shopId);
  const definitions = await listAttributeDefinitionsForGame(
    prisma,
    CODM_GAME_KEY,
    true,
  );
  const normalizedAttributes = normalizeAccountAttributesForWrite(
    input.attributes,
    definitions,
  );

  // Pre-validate optional email before hitting Xianyu
  if (input.email) {
    await assertOptionalEmailForWrite(
      prisma,
      input.email,
      undefined,
      CODM_GAME_KEY,
    );
  }

  const sdk = gateway ?? configuredXianyuClient();
  const authorizedShops = await sdk.shops();
  const targetShop = authorizedShops.find(
    (s) => s.authorize_id === input.shopId && s.is_valid,
  );
  if (!targetShop) {
    throw new DomainError(
      "INVALID_SHOP",
      "目标店铺授权无效，请先在店铺管理刷新授权",
      409,
    );
  }

  // Step 1: Create draft product on 闲管家
  const created = await sdk.create(
    {
      title: content.title,
      description: content.content,
      images: content.images,
      price: input.price,
    },
    profile,
    authorizedShops,
  );

  const productId = created.product_id;
  let remoteStatus = created.product_status || XIANYU_REMOTE_STATUS.draft;
  let publishFailedMessage: string | null = null;

  // Step 2: Publish immediately if requested
  if (input.publishNow) {
    try {
      await sdk.publish(productId, [targetShop.user_name]);
      remoteStatus = XIANYU_REMOTE_STATUS.listed;
    } catch (error) {
      publishFailedMessage =
        error instanceof XianyuError || error instanceof DomainError
          ? error.message
          : "闲鱼发布请求失败";
    }
  }

  const willShowInShop =
    Boolean(input.showInShop) &&
    Boolean(input.publishNow) &&
    !publishFailedMessage;

  const expected: SyncExpected = {
    action: input.publishNow && !publishFailedMessage ? "publish" : "create",
    title: content.title,
    description: content.content,
    images: content.images,
    priceCents: content.price,
    targetStatus: remoteStatus,
    requestedAt: Date.now(),
  };

  const saved = await prisma.$transaction(async (tx) => {
    const emailRecord = await assertOptionalEmailForWrite(
      tx,
      input.email ?? null,
      undefined,
      CODM_GAME_KEY,
    );
    const serialNumber = willShowInShop ? await nextCodmSerial(tx) : null;

    await tx.xianyuShop.upsert({
      where: { id: targetShop.authorize_id },
      create: {
        id: targetShop.authorize_id,
        username: targetShop.user_name,
        name: targetShop.shop_name || targetShop.user_name,
        valid: targetShop.is_valid,
      },
      update: {
        username: targetShop.user_name,
        name: targetShop.shop_name || targetShop.user_name,
        valid: targetShop.is_valid,
      },
    });

    const row = await tx.xianyuProduct.create({
      data: {
        productId,
        shopId: targetShop.authorize_id,
        title: content.title,
        description: content.content,
        images: content.images,
        price: Number((content.price / 100).toFixed(2)),
        remoteStatus,
        publishStatus: input.publishNow && !publishFailedMessage ? 2 : 1,
        stock: 1,
        syncState: publishFailedMessage
          ? XIANYU_SYNC_STATE.failed
          : XIANYU_SYNC_STATE.verifying,
        syncMessage: publishFailedMessage
          ? `草稿已创建，但发布失败：${publishFailedMessage}`
          : null,
        syncExpected: publishFailedMessage
          ? Prisma.DbNull
          : (expected as unknown as Prisma.InputJsonValue),
        showInShop: willShowInShop,
        ignored: false,
        serialNumber,
        attributes: normalizedAttributes as unknown as Prisma.InputJsonValue,
        costPrice: input.costPrice ?? 0,
        email: emailRecord ? input.email! : null,
      },
      include: { shop: true },
    });

    if (emailRecord) {
      await syncEmailBindStatusFromProducts(tx, input.email!, CODM_GAME_KEY);
    }

    await writeSyncLog(tx, {
      direction: "out",
      source: actor ? "admin" : "api",
      action: input.publishNow ? "新建并发布商品" : "新建闲鱼草稿",
      result: publishFailedMessage ? "failed" : "verifying",
      message: publishFailedMessage,
      localId: row.id,
      serialNumber: row.serialNumber,
      productId,
      shopId: row.shopId,
      changes: {
        after: {
          title: row.title,
          price: Number(row.price),
          remoteStatus: row.remoteStatus,
        },
      },
    });

    if (!publishFailedMessage) {
      await enqueueVerifyTask(tx, productId, 4000);
    } else {
      await upsertAlert(tx, `sync/${row.id}`, {
        productId,
        localId: row.id,
        message: `草稿已创建，但发布失败：${publishFailedMessage}`,
      });
    }

    if (actor) {
      await record(
        tx,
        actor,
        input.publishNow ? "新建并发布商品" : "新建闲鱼草稿",
        Number(row.id),
        {
          after: productSnapshot(row),
        },
      );
    }

    return row;
  });

  if (publishFailedMessage) {
    throw new DomainError(
      "PUBLISH_FAILED",
      `闲管家草稿已创建（编号 ${productId}），但上架失败：${publishFailedMessage}`,
      502,
    );
  }

  const allDefinitions = await listAttributeDefinitionsForGame(
    prisma,
    CODM_GAME_KEY,
  );
  return serializeAdminProduct(saved, allDefinitions, CODM_GAME_KEY);
}

export async function updateXianyuProduct(
  id: number,
  input: AdminAccountUpdateInput,
  actor?: number,
  gateway?: Gateway,
): Promise<AdminAccount> {
  const existing = await prisma.xianyuProduct.findUnique({
    where: { id },
    include: { shop: true },
  });
  if (!existing) {
    throw new DomainError("NOT_FOUND", "商品不存在", 404);
  }

  const isSold =
    existing.remoteStatus === XIANYU_REMOTE_STATUS.sold ||
    existing.soldAt !== null;
  const isDeleted = existing.remoteStatus === XIANYU_REMOTE_STATUS.deleted;

  const existingImages = normalizeImages(existing.images);
  const nextTitle = input.title ?? existing.title;
  const nextDescription = input.description ?? existing.description;
  const nextImages = input.images ?? existingImages;
  const nextPrice = input.price ?? Number(existing.price);

  const titleChanged = nextTitle !== existing.title;
  const descChanged = nextDescription !== existing.description;
  const imagesChanged = !sameImages(nextImages, existingImages);
  const priceChanged =
    Math.round(nextPrice * 100) !== Math.round(Number(existing.price) * 100);
  const contentChanged =
    titleChanged || descChanged || imagesChanged || priceChanged;

  const currentListed = existing.remoteStatus === XIANYU_REMOTE_STATUS.listed;
  const statusChanged =
    input.status !== undefined &&
    ((input.status === ACCOUNT_STATUS.listed && !currentListed) ||
      (input.status === ACCOUNT_STATUS.unlisted && currentListed));

  const hasRemoteMutation = contentChanged || statusChanged;

  // Validate attributes before any remote write
  const existingAttrs = normalizeAccountAttributes(existing.attributes);
  const attrDefinitions = await listAttributeDefinitionsForUpdate(
    prisma,
    existingAttrs,
    CODM_GAME_KEY,
  );
  const nextAttributes =
    input.attributes === undefined
      ? undefined
      : normalizeAccountAttributesForWrite(
          input.attributes,
          attrDefinitions,
          existingAttrs,
        );

  // Validate optional email before any remote write
  const nextEmail = input.email === undefined ? existing.email : input.email;
  if (input.email !== undefined && input.email !== existing.email) {
    if (isSold && input.email !== null) {
      throw new DomainError("ACCOUNT_SOLD", "已售商品不能重新绑定邮箱", 409);
    }
    await assertOptionalEmailForWrite(
      prisma,
      input.email,
      existing.id,
      CODM_GAME_KEY,
    );
  }

  let syncExpected: SyncExpected | null = null;
  let nextRemoteStatus = existing.remoteStatus;
  let nextPublishStatus = existing.publishStatus;
  let nextRemoteUpdateTime = existing.remoteUpdateTime;

  if (hasRemoteMutation) {
    if (!xianyuWriteEnabled()) {
      throw new DomainError(
        "DISABLED",
        "闲鱼写入未启用（请配置 XIANYU_WRITE_ENABLED=true）",
        409,
      );
    }
    if (isSold) {
      throw new DomainError(
        "ACCOUNT_SOLD",
        "已售商品不允许修改闲鱼内容或上下架状态",
        409,
      );
    }
    if (isDeleted) {
      throw new DomainError(
        "PRODUCT_DELETED",
        "该商品已在闲鱼删除，无法推送修改",
        409,
      );
    }
    if (
      input.expectedRemoteUpdateTime !== undefined &&
      BigInt(input.expectedRemoteUpdateTime) !== existing.remoteUpdateTime
    ) {
      throw new DomainError(
        "STALE_LISTING",
        "闲鱼商品版本已变化，请刷新后再编辑",
        409,
      );
    }

    const validatedContent = publicContent({
      title: nextTitle,
      description: nextDescription,
      images: nextImages,
      price: nextPrice,
    });

    const sdk = gateway ?? configuredXianyuClient();

    // Fresh remote detail check (optimistic lock against concurrent Xianyu App edits)
    const detail = await sdk.detail(existing.productId);
    if (detail.product_status === XIANYU_REMOTE_STATUS.sold) {
      await syncProductById(existing.productId, "pre-write", sdk);
      throw new DomainError(
        "ACCOUNT_SOLD",
        "该商品已在闲鱼售出，已自动同步最新状态",
        409,
      );
    }
    if (detail.product_status === XIANYU_REMOTE_STATUS.deleted) {
      await syncProductById(existing.productId, "pre-write", sdk);
      throw new DomainError(
        "PRODUCT_DELETED",
        "该商品已在闲鱼删除，已自动同步最新状态",
        409,
      );
    }
    if (
      existing.remoteUpdateTime !== 0n &&
      BigInt(detail.update_time) !== existing.remoteUpdateTime
    ) {
      await syncProductById(existing.productId, "pre-write", sdk);
      throw new DomainError(
        "STALE_LISTING",
        "闲鱼端刚刚修改了该商品，已自动刷新为最新内容，请核对后再提交",
        409,
      );
    }

    try {
      if (contentChanged) {
        if (priceChanged && !titleChanged && !descChanged && !imagesChanged) {
          await sdk.editPrice(existing.productId, validatedContent.price);
          syncExpected = {
            action: "editPrice",
            priceCents: validatedContent.price,
            requestedAt: Date.now(),
          };
        } else {
          await sdk.edit(
            existing.productId,
            {
              title: validatedContent.title,
              description: validatedContent.content,
              images: validatedContent.images,
              price: nextPrice,
            },
            [existing.shop.username],
          );
          syncExpected = {
            action: "edit",
            title: validatedContent.title,
            description: validatedContent.content,
            images: validatedContent.images,
            priceCents: validatedContent.price,
            requestedAt: Date.now(),
          };
        }
      }

      if (statusChanged && input.status === ACCOUNT_STATUS.listed) {
        if (detail.product_status === XIANYU_REMOTE_STATUS.soldOut) {
          throw new DomainError(
            "SOLD_OUT",
            "闲鱼商品当前为已售罄，请先在闲鱼核实成交状态",
            409,
          );
        }
        await sdk.publish(existing.productId, [existing.shop.username]);
        nextRemoteStatus = XIANYU_REMOTE_STATUS.listed;
        nextPublishStatus = 2;
        syncExpected = {
          ...syncExpected,
          action: "publish",
          title: validatedContent.title,
          description: validatedContent.content,
          images: validatedContent.images,
          priceCents: validatedContent.price,
          targetStatus: XIANYU_REMOTE_STATUS.listed,
          requestedAt: Date.now(),
        };
      } else if (statusChanged && input.status === ACCOUNT_STATUS.unlisted) {
        await sdk.downShelf(existing.productId);
        nextRemoteStatus = XIANYU_REMOTE_STATUS.unlisted;
        nextPublishStatus = 4;
        syncExpected = {
          ...syncExpected,
          action: "downShelf",
          targetStatus: XIANYU_REMOTE_STATUS.unlisted,
          requestedAt: Date.now(),
        };
      }
      nextRemoteUpdateTime = BigInt(detail.update_time);
    } catch (error) {
      const msg =
        error instanceof XianyuError || error instanceof DomainError
          ? error.message
          : "闲鱼同步写入失败，请稍后重试";
      await writeSyncLog(prisma, {
        direction: "out",
        source: actor ? "admin" : "api",
        action: statusChanged
          ? input.status === ACCOUNT_STATUS.listed
            ? "上架闲鱼商品"
            : "下架闲鱼商品"
          : priceChanged && !titleChanged && !descChanged && !imagesChanged
            ? "闲鱼改价"
            : "编辑闲鱼商品",
        result: "failed",
        message: msg,
        localId: existing.id,
        serialNumber: existing.serialNumber,
        productId: existing.productId,
        shopId: existing.shopId,
      });
      throw error;
    }
  }

  // Resolve final local extension fields
  const nextIgnored = input.ignored ?? existing.ignored;
  let nextShowInShop =
    input.showInShop !== undefined ? input.showInShop : existing.showInShop;
  if (
    nextIgnored ||
    nextRemoteStatus !== XIANYU_REMOTE_STATUS.listed ||
    isSold
  ) {
    if (input.showInShop === true) {
      throw new DomainError(
        "CANNOT_SHOW_IN_SHOP",
        "仅闲鱼在售且未忽略的商品可以开启前台展示",
        409,
      );
    }
    nextShowInShop = false;
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (input.email !== undefined && input.email !== existing.email) {
      await assertOptionalEmailForWrite(
        tx,
        input.email,
        existing.id,
        CODM_GAME_KEY,
      );
    }

    const serialNumber =
      nextShowInShop && !existing.serialNumber
        ? await nextCodmSerial(tx)
        : existing.serialNumber;

    const row = await tx.xianyuProduct.update({
      where: { id: existing.id },
      data: {
        title: nextTitle,
        description: nextDescription,
        images: nextImages,
        price: Number(nextPrice.toFixed(2)),
        remoteStatus: nextRemoteStatus,
        publishStatus: nextPublishStatus,
        remoteUpdateTime: nextRemoteUpdateTime,
        ...(hasRemoteMutation
          ? {
              syncState: XIANYU_SYNC_STATE.verifying,
              syncMessage: null,
              syncExpected: syncExpected as unknown as Prisma.InputJsonValue,
              lastSyncedAt: new Date(),
            }
          : {}),
        showInShop: nextShowInShop,
        ignored: nextIgnored,
        serialNumber,
        ...(nextAttributes !== undefined
          ? { attributes: nextAttributes as unknown as Prisma.InputJsonValue }
          : {}),
        ...(input.costPrice !== undefined
          ? { costPrice: input.costPrice }
          : {}),
        ...(input.soldPrice !== undefined
          ? { soldPrice: input.soldPrice }
          : {}),
        ...(input.email !== undefined ? { email: nextEmail } : {}),
      },
      include: { shop: true },
    });

    if (input.email !== undefined && input.email !== existing.email) {
      await syncEmailBindStatusFromProducts(tx, existing.email, CODM_GAME_KEY);
      await syncEmailBindStatusFromProducts(tx, nextEmail, CODM_GAME_KEY);
    }

    if (isSold && input.soldPrice !== undefined && input.soldPrice !== null) {
      await clearAlert(tx, `sale/${existing.id}`);
    }

    if (hasRemoteMutation) {
      await clearAlert(tx, `sync/${existing.id}`);
      await enqueueVerifyTask(tx, existing.productId, 4000);
      await writeSyncLog(tx, {
        direction: "out",
        source: actor ? "admin" : "api",
        action: statusChanged
          ? input.status === ACCOUNT_STATUS.listed
            ? "上架闲鱼商品"
            : "下架闲鱼商品"
          : priceChanged && !titleChanged && !descChanged && !imagesChanged
            ? "闲鱼改价"
            : "编辑闲鱼商品",
        result: "verifying",
        localId: row.id,
        serialNumber: row.serialNumber,
        productId: row.productId,
        shopId: row.shopId,
        changes: {
          before: {
            title: existing.title,
            price: Number(existing.price),
            remoteStatus: existing.remoteStatus,
          },
          after: {
            title: row.title,
            price: Number(row.price),
            remoteStatus: row.remoteStatus,
          },
        },
      });
    }

    if (actor) {
      await record(
        tx,
        actor,
        hasRemoteMutation ? "编辑闲鱼商品" : "更新商品扩展字段",
        Number(row.id),
        {
          before: productSnapshot(existing),
          after: productSnapshot(row),
        },
      );
    }

    return row;
  });

  const allDefinitions = await listAttributeDefinitionsForGame(
    prisma,
    CODM_GAME_KEY,
  );
  return serializeAdminProduct(updated, allDefinitions, CODM_GAME_KEY);
}

export async function updateXianyuProductStatus(
  id: number,
  status: AccountWritableStatus,
  expectedRemoteUpdateTime?: number,
  actor?: number,
  gateway?: Gateway,
): Promise<AdminAccount> {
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
): Promise<AdminAccount> {
  const existing = await prisma.xianyuProduct.findUnique({
    where: { id },
    include: { shop: true },
  });
  if (!existing) {
    throw new DomainError("NOT_FOUND", "商品不存在", 404);
  }

  const alreadySold =
    existing.remoteStatus === XIANYU_REMOTE_STATUS.sold ||
    existing.soldAt !== null;

  // Fill sold price for already-sold product (no Xianyu API call needed)
  if (alreadySold) {
    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.xianyuProduct.update({
        where: { id: existing.id },
        data: {
          soldPrice: input.soldPrice,
          soldAt: existing.soldAt ?? new Date(),
        },
        include: { shop: true },
      });
      await clearAlert(tx, `sale/${existing.id}`);
      if (actor) {
        await record(tx, actor, "补录实际成交价", Number(row.id), {
          soldPrice: input.soldPrice,
        });
      }
      return row;
    });
    const definitions = await listAttributeDefinitionsForGame(
      prisma,
      CODM_GAME_KEY,
    );
    return serializeAdminProduct(updated, definitions, CODM_GAME_KEY);
  }

  // Mark sold locally first (immediate stop-sell on storefront & release email)
  const soldAt = new Date();
  let syncState = existing.syncState;
  let syncMessage: string | null = null;
  let syncExpected: SyncExpected | null = null;
  let nextRemoteStatus = existing.remoteStatus;
  let needsUrgentAlert = false;

  if (existing.remoteStatus === XIANYU_REMOTE_STATUS.listed) {
    if (xianyuWriteEnabled()) {
      const sdk = gateway ?? configuredXianyuClient();
      try {
        await sdk.downShelf(existing.productId);
        nextRemoteStatus = XIANYU_REMOTE_STATUS.unlisted;
        syncState = XIANYU_SYNC_STATE.verifying;
        syncExpected = {
          action: "sell",
          targetStatus: XIANYU_REMOTE_STATUS.unlisted,
          requestedAt: Date.now(),
        };
        needsUrgentAlert = true;
      } catch (error) {
        syncState = XIANYU_SYNC_STATE.failed;
        syncMessage =
          error instanceof XianyuError || error instanceof DomainError
            ? `已售但闲鱼下架失败：${error.message}`
            : "已售但闲鱼下架失败，请立即手动下架";
        needsUrgentAlert = true;
      }
    } else {
      syncState = XIANYU_SYNC_STATE.failed;
      syncMessage = "闲鱼写入未启用，请立即手动下架闲鱼商品";
      needsUrgentAlert = true;
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.xianyuProduct.update({
      where: { id: existing.id },
      data: {
        soldPrice: input.soldPrice,
        soldAt,
        showInShop: false,
        email: null,
        remoteStatus: nextRemoteStatus,
        syncState,
        syncMessage,
        syncExpected: syncExpected
          ? (syncExpected as unknown as Prisma.InputJsonValue)
          : Prisma.DbNull,
        lastSyncedAt: new Date(),
      },
      include: { shop: true },
    });

    if (existing.email) {
      await releaseEmailBindStatus(tx, existing.email, CODM_GAME_KEY);
    }

    await clearAlert(tx, `sale/${existing.id}`);
    await clearAlert(tx, `soldout/${existing.id}`);

    if (needsUrgentAlert) {
      await upsertAlert(tx, `urgent/${existing.id}`, {
        productId: existing.productId,
        localId: existing.id,
        message: syncMessage ?? "已售商品正在确认闲鱼下架，请核对停卖状态",
      });
    }

    if (syncExpected) {
      await enqueueVerifyTask(tx, existing.productId, 4000);
    }

    if (existing.remoteStatus === XIANYU_REMOTE_STATUS.listed) {
      await writeSyncLog(tx, {
        direction: "out",
        source: actor ? "admin" : "api",
        action: "售出同步下架",
        result: syncExpected ? "verifying" : "failed",
        message: syncMessage,
        localId: row.id,
        serialNumber: row.serialNumber,
        productId: row.productId,
        shopId: row.shopId,
      });
    }

    if (actor) {
      await record(tx, actor, "确认售出", Number(row.id), {
        before: productSnapshot(existing),
        after: productSnapshot(row),
        soldPrice: input.soldPrice,
      });
    }

    return row;
  });

  const definitions = await listAttributeDefinitionsForGame(
    prisma,
    CODM_GAME_KEY,
  );
  return serializeAdminProduct(updated, definitions, CODM_GAME_KEY);
}

export async function deleteXianyuProduct(
  id: number,
  actor?: number,
  gateway?: Gateway,
): Promise<{ deleted: true; remoteDeleted: boolean }> {
  const existing = await prisma.xianyuProduct.findUnique({
    where: { id },
    include: { shop: true },
  });
  if (!existing) {
    throw new DomainError("NOT_FOUND", "商品不存在", 404);
  }
  if (
    existing.remoteStatus === XIANYU_REMOTE_STATUS.sold ||
    existing.soldAt !== null
  ) {
    throw new DomainError(
      "ACCOUNT_SOLD",
      "已售商品不可删除，请保留成交记录",
      409,
    );
  }

  let remoteDeleted = existing.remoteStatus === XIANYU_REMOTE_STATUS.deleted;

  if (!remoteDeleted) {
    if (!canDeleteRemoteDraft(existing.remoteStatus, existing.publishStatus)) {
      throw new DomainError(
        "DELETE_NOT_SUPPORTED",
        "闲管家仅支持删除草稿箱/待发布商品；已上架或闲鱼 App 已下架的商品请在闲鱼 App 手动删除，或在此处标记「忽略」",
        409,
      );
    }
    if (!xianyuWriteEnabled()) {
      throw new DomainError(
        "DISABLED",
        "闲鱼写入未启用，无法删除远端草稿",
        409,
      );
    }
    const sdk = gateway ?? configuredXianyuClient();
    const detail = await sdk.detail(existing.productId);
    if (detail.product_status === XIANYU_REMOTE_STATUS.deleted) {
      remoteDeleted = true;
    } else if (
      !canDeleteRemoteDraft(
        detail.product_status,
        detail.publish_status ?? null,
      )
    ) {
      await syncProductById(existing.productId, "pre-delete", sdk);
      throw new DomainError(
        "DELETE_NOT_SUPPORTED",
        "远端商品已不是可删除草稿状态，请在闲鱼 App 手动删除或标记忽略",
        409,
      );
    } else {
      await sdk.deleteDraft(existing.productId);
      remoteDeleted = true;
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.xianyuProduct.delete({ where: { id: existing.id } });
    if (existing.email) {
      await releaseEmailBindStatus(tx, existing.email, CODM_GAME_KEY);
    }
    await tx.xianyuAlert.deleteMany({ where: { localId: existing.id } });
    await writeSyncLog(tx, {
      direction: "out",
      source: actor ? "admin" : "api",
      action: "删除闲鱼草稿",
      result: "done",
      localId: existing.id,
      serialNumber: existing.serialNumber,
      productId: existing.productId,
      shopId: existing.shopId,
    });
    if (actor) {
      await record(tx, actor, "删除商品", Number(existing.id), {
        before: productSnapshot(existing),
        productId: existing.productId,
      });
    }
  });

  return { deleted: true, remoteDeleted };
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
    existing.soldAt !== null ||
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

export async function syncDashboard() {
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
  const [history, errors, queued, verifyingCount] = await Promise.all([
    tasks.findMany({ orderBy: { updatedAt: "desc" }, take: 60 }),
    tasks.findMany({
      where: { state: "failed" },
      orderBy: { updatedAt: "desc" },
      take: 50,
    }),
    tasks.count({ where: { state: "queued" } }),
    prisma.xianyuProduct.count({
      where: { syncState: XIANYU_SYNC_STATE.verifying },
    }),
  ]);
  return {
    alerts: await alertInbox(),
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
    history,
    errors,
    queued,
    verifyingCount,
  };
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
}) {
  return (
    (
      await tasks.createMany({
        data: [{ ...data, due: new Date() }],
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
  if (t.source === "full" && t.page === 1) {
    await syncShops(sdk);
  }
  const result = await sdk.products(
    t.page,
    100,
    t.start === null ? undefined : [t.start, end],
  );
  const more = t.page * 100 < result.count;
  if (more && (!result.list.length || t.page >= 100))
    throw new DomainError("LIMIT", "列表分页不完整，请缩小扫描范围");

  await prisma.$transaction(async (tx) => {
    const ids = result.list.map((p) => p.product_id);
    if (ids.length) {
      await tx.xianyuTask.createMany({
        data: ids.map((productId) => ({
          due: new Date(),
          source: t.source,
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
    if (t.source === "full") {
      // Also enqueue all known non-deleted local products (covers >6 month items not in product/list)
      await tx.$executeRaw`
        INSERT INTO xianyu_tasks(id, source, product_id, updated_at, due)
        SELECT ${t.id}::text || '/' || product_id, 'full', product_id, now() AT TIME ZONE 'UTC', now() AT TIME ZONE 'UTC'
        FROM xianyu_products
        WHERE remote_status <> -1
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
              for (const shop of cachedShops) {
                const info = {
                  username: shop.user_name,
                  name: shop.shop_name || shop.user_name,
                  valid: shop.is_valid,
                };
                await prisma.xianyuShop.upsert({
                  where: { id: shop.authorize_id },
                  create: { id: shop.authorize_id, ...info },
                  update: info,
                });
              }
              shopsSyncedOnce = true;
            }
            const res = await syncProductById(
              t.productId,
              t.source,
              sdk,
              cachedShops,
              shopsSyncedOnce,
            );
            let taskMessage = res.action;
            if (
              res.action === "已拉取新商品" &&
              res.product &&
              res.product.remoteStatus === XIANYU_REMOTE_STATUS.listed &&
              !res.product.ignored &&
              current.ai &&
              input.enrichNewProduct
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
              } catch (aiError) {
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
      soldAt: null,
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
      soldAt: true,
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
    const product = await tx.xianyuProduct.findUnique({
      where: { id: BigInt(accountId) },
    });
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
      product.soldAt === null;

    const willTurnOnShop =
      options.autoShowInShop &&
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
    const updated = changed
      ? await tx.xianyuProduct.update({
          where: { id: product.id },
          data: {
            ...(attrsChanged ? { attributes: nextAttrs } : {}),
            ...(willTurnOnShop ? { showInShop: true, serialNumber } : {}),
          },
        })
      : product;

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
        soldAt: true,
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
          row.soldAt === null;
        if (!eligible || row.showInShop) {
          skippedCount += 1;
          continue;
        }
        const serialNumber = row.serialNumber ?? (await nextCodmSerial(tx));
        await tx.xianyuProduct.update({
          where: { id: row.id },
          data: { showInShop: true, serialNumber },
        });
        updatedCount += 1;
      }
    } else if (operation === "hide_from_shop") {
      const targetIds = rows.filter((r) => r.showInShop).map((r) => r.id);
      if (targetIds.length > 0) {
        const res = await tx.xianyuProduct.updateMany({
          where: { id: { in: targetIds } },
          data: { showInShop: false },
        });
        updatedCount = res.count;
      }
      skippedCount = rows.length - updatedCount;
    } else if (operation === "ignore") {
      const targetIds = rows.filter((r) => !r.ignored).map((r) => r.id);
      if (targetIds.length > 0) {
        const res = await tx.xianyuProduct.updateMany({
          where: { id: { in: targetIds } },
          data: { ignored: true, showInShop: false },
        });
        updatedCount = res.count;
      }
      skippedCount = rows.length - updatedCount;
    } else if (operation === "unignore") {
      const targetIds = rows.filter((r) => r.ignored).map((r) => r.id);
      if (targetIds.length > 0) {
        const res = await tx.xianyuProduct.updateMany({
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
