import { prisma } from "@wuliuqi/db";
import type { Prisma, XianyuProduct } from "@prisma/client";
import { DomainError } from "./admin";
import { deriveAccountStatus, normalizeImages } from "./serializers";

type Tx = Prisma.TransactionClient;

export function productSnapshot(p: XianyuProduct) {
  return {
    title: p.title,
    description: p.description,
    price: Number(p.price),
    images: normalizeImages(p.images),
    remoteStatus: p.remoteStatus,
    status: deriveAccountStatus(p.remoteStatus, p.confirmedAt),
    showInShop: p.showInShop,
    ignored: p.ignored,
    version: p.updatedAt.toISOString(),
  };
}

export async function record(
  tx: Pick<Tx, "apiAudit">,
  actor: number | undefined,
  action: string,
  localProductId: number | undefined,
  detail: Prisma.InputJsonObject,
  source = actor ? "admin" : "sync",
) {
  await tx.apiAudit.create({
    data: {
      actor,
      action,
      productId: localProductId,
      source,
      result: "成功",
      detail,
    },
  });
}

function recoverable(detail: Prisma.JsonValue) {
  const v = (detail as { before?: ReturnType<typeof productSnapshot> } | null)
    ?.before;
  if (
    !v ||
    typeof v.title !== "string" ||
    !v.title.trim() ||
    typeof v.description !== "string" ||
    !v.description.trim() ||
    typeof v.price !== "number" ||
    v.price <= 0 ||
    !Array.isArray(v.images) ||
    !v.images.length ||
    v.images.some(
      (url) => typeof url !== "string" || !/^https?:\/\//i.test(url),
    )
  )
    return null;
  return {
    title: v.title,
    description: v.description,
    images: v.images,
    price: v.price,
  };
}

export async function productHistory(id: number, page = 1) {
  const row = await prisma.xianyuProduct.findUnique({
    where: { id },
    include: { shop: true },
  });
  if (!row) throw new DomainError("NOT_FOUND", "商品不存在", 404);
  const [entries, syncEntries] = await Promise.all([
    prisma.apiAudit.findMany({
      where: { productId: id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 31,
      skip: (page - 1) * 30,
    }),
    prisma.xianyuSyncLog.findMany({
      where: {
        OR: [{ localId: String(id) }, { productId: row.productId }],
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 30,
    }),
  ]);
  const actors = await prisma.user.findMany({
    where: { id: { in: entries.flatMap((e) => (e.actor ? [e.actor] : [])) } },
    select: { id: true, name: true },
  });
  return {
    id,
    productId: row.productId,
    itemId: row.itemId,
    shopName: row.shop?.name ?? "待核实",
    serial: row.serialNumber,
    syncState: row.syncState,
    syncMessage: row.syncMessage,
    current: productSnapshot(row),
    more: entries.length > 30,
    events: entries.slice(0, 30).map((e) => ({
      ...e,
      name: actors.find((a) => a.id === e.actor)?.name,
      restore: recoverable(e.detail),
    })),
    syncLogs: syncEntries,
  };
}

export function extractRecoverableFields(detail: Prisma.JsonValue) {
  return recoverable(detail);
}

export function unreadAlerts() {
  return prisma.xianyuAlert.count({ where: { acknowledgedBy: null } });
}

export async function alertInbox() {
  const [list, count] = await Promise.all([
    prisma.xianyuAlert.findMany({
      orderBy: [
        { acknowledgedBy: { sort: "asc", nulls: "first" } },
        { updatedAt: "desc" },
      ],
      take: 100,
    }),
    prisma.xianyuAlert.count({ where: { acknowledgedBy: null } }),
  ]);
  return {
    count,
    list: list.map((a) => ({ ...a, localId: a.localId?.toString() ?? null })),
  };
}

export async function acknowledge(actor: number, key: string, version: string) {
  if (key.startsWith("urgent/"))
    throw new DomainError("ACTIVE", "请先核实已售商品已在闲鱼停止销售", 409);
  await prisma.$transaction(async (tx) => {
    const result = await tx.xianyuAlert.updateMany({
      where: { key, updatedAt: new Date(version), acknowledgedBy: null },
      data: { acknowledgedBy: actor },
    });
    if (!result.count)
      throw new DomainError("STALE", "告警已变化，请刷新", 409);
    await record(tx, actor, "确认告警", undefined, { key });
  });
}
