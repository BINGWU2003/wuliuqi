import { prisma } from "@wuliuqi/db";
import type { Prisma, CodmAccount } from "@prisma/client";
import { plainDescription } from "@wuliuqi/xianyu";
import { adminAccountUpdateSchema } from "@wuliuqi/validators";
import { DomainError, updateAdminAccount } from "./admin";
import { asRichText } from "./xianyu";

type Tx = Prisma.TransactionClient;
export const serializable = {
  isolationLevel: "Serializable" as const,
  timeout: 20000,
};
export function snapshot(a: CodmAccount) {
  return {
    title: a.title,
    description: plainDescription(a.describe ?? ""),
    price: Number(a.price),
    images: Array.isArray(a.images)
      ? a.images.filter((v): v is string => typeof v === "string")
      : [],
    status: a.status,
    version: a.updatedAt.toISOString(),
  };
}
export async function record(
  tx: Tx,
  actor: number | undefined,
  action: string,
  productId: number | undefined,
  detail: Prisma.InputJsonObject,
  source = actor ? "admin" : "sync",
) {
  await tx.apiAudit.create({
    data: { actor, action, productId, source, result: "成功", detail },
  });
}

export async function adminWrite<T>(
  actor: number,
  action: string,
  id: number | undefined,
  work: (tx: Tx) => Promise<T>,
) {
  try {
    return await prisma.$transaction(async (tx) => {
      const before = id
        ? await tx.codmAccount.findUnique({ where: { id } })
        : null;
      const result = await work(tx);
      const productId = id ?? (result as { id: number }).id;
      const after = await tx.codmAccount.findUniqueOrThrow({
        where: { id: productId },
      });
      await record(tx, actor, action, productId, {
        ...(before ? { before: snapshot(before) } : {}),
        after: snapshot(after),
      });
      return result;
    }, serializable);
  } catch (e) {
    await prisma.apiAudit
      .create({
        data: {
          actor,
          action,
          source: "admin",
          productId: id,
          result: e instanceof DomainError ? e.code : "失败",
        },
      })
      .catch(() => undefined);
    throw e;
  }
}
function recoverable(detail: Prisma.JsonValue) {
  const v = (detail as { before?: ReturnType<typeof snapshot> } | null)?.before;
  if (
    !v ||
    typeof v.title !== "string" ||
    !v.title.trim() ||
    typeof v.description !== "string" ||
    !v.description.trim() ||
    typeof v.price !== "number" ||
    !Array.isArray(v.images) ||
    !v.images.length ||
    v.images.some((url) => typeof url !== "string" || !/^https:\/\//i.test(url))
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
  const row = await prisma.codmAccount.findUnique({
    where: { id },
    include: { publication: true, xianyuMappings: { include: { shop: true } } },
  });
  if (!row) throw new DomainError("NOT_FOUND", "账号不存在", 404);
  const entries = await prisma.apiAudit.findMany({
    where: { productId: id },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 31,
    skip: (page - 1) * 30,
  });
  const actors = await prisma.user.findMany({
    where: { id: { in: entries.flatMap((e) => (e.actor ? [e.actor] : [])) } },
    select: { id: true, name: true },
  });
  return {
    id,
    serial: row.serialNumber,
    current: snapshot(row),
    archived: !!row.deletedAt,
    publication: row.publication?.state,
    links: row.xianyuMappings.map((l) => ({
      productId: l.productId,
      shop: l.shop.name,
      itemId: l.itemId,
      state: l.state,
    })),
    more: entries.length > 30,
    events: entries.slice(0, 30).map((e) => ({
      ...e,
      name: actors.find((a) => a.id === e.actor)?.name,
      restore: recoverable(e.detail),
    })),
  };
}
export async function restoreFields(
  actor: number,
  id: number,
  eventId: string,
  version: string,
) {
  return adminWrite(actor, "恢复公开字段", id, async (tx) => {
    const a = await tx.codmAccount.findUnique({
      where: { id },
      include: { publication: true, xianyuMappings: true },
    });
    if (
      !a ||
      a.deletedAt ||
      a.status === 3 ||
      a.updatedAt.toISOString() !== version
    )
      throw new DomainError("STALE", "商品已售、已归档或版本已变化", 409);
    if (
      (a.publication &&
        !["confirmed", "cancelled"].includes(a.publication.state)) ||
      a.xianyuMappings.some((l) => l.state === "conflict")
    )
      throw new DomainError("BUSY", "请先核对发布任务和关联冲突", 409);
    const e = await tx.apiAudit.findFirst({
      where: { id: eventId, productId: id, result: "成功" },
    });
    const fields = e && recoverable(e.detail);
    if (!fields)
      throw new DomainError(
        "INVALID_HISTORY",
        "该记录没有可恢复的公开字段",
        409,
      );
    const input = adminAccountUpdateSchema.parse({
      ...fields,
      description: asRichText(fields.description),
    });
    return updateAdminAccount(id, input, undefined, tx);
  });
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
    list: list.map((a) => ({ ...a, accountId: a.accountId?.toString() })),
  };
}
export async function acknowledge(actor: number, key: string, version: string) {
  if (key.startsWith("urgent/"))
    throw new DomainError("ACTIVE", "请先核实已售商品已停止销售", 409);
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
