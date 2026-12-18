import { prisma } from "@wuliuqi/db";
import type { Prisma } from "@prisma/client";
import { XianyuError } from "@wuliuqi/xianyu";
import { DomainError } from "./admin";
import { configuredXianyuClient } from "./gateway";
import { publicationEnabled } from "./publication";
type Gateway = ReturnType<typeof configuredXianyuClient>;
function block(message: string): never {
  throw new DomainError("REMOVE", message, 409);
}
export async function removalInfo(
  id: number,
  tx: Prisma.TransactionClient = prisma,
  sdk?: Gateway,
) {
  const a = await tx.codmAccount.findUnique({
    where: { id, deletedAt: null },
    include: { publication: true, xianyuMappings: { include: { shop: true } } },
  });
  if (!a || a.status !== 2) block("仅可删除或解绑已下架的未售账号");
  const link = a.xianyuMappings[0],
    job = a.publication,
    productId = link?.productId ?? job?.productId;
  if (
    job &&
    ![
      "confirmed",
      "cancelled",
      "failed",
      "delete_rejected",
      "remote_deleted",
      "delete_unknown",
    ].includes(job.state)
  )
    block("请先核对未完成的闲鱼任务");
  if (job?.productId && job.productId !== productId) block("关联编号不一致");
  if (!productId && a.xianyuUrl) block("未核实的闲鱼链接，请先核对关联");
  const info = {
    productId,
    shop: link?.shop.name ?? a.publishShopId,
    shopId: link?.shopId ?? a.publishShopId,
    serialNumber: a.serialNumber,
    version: a.updatedAt,
    jobVersion: job?.version,
    canDelete: false,
    remoteDeleted: job?.state === "remote_deleted",
  };
  if (!productId || info.remoteDeleted) return info;
  const p = await (sdk ?? configuredXianyuClient(tx)).detail(productId);
  const entries = p.publish_shop ?? [],
    entry = entries[0];
  if (
    p.product_id !== productId ||
    entries.length > 1 ||
    (p.product_status !== -1 &&
      (!entry ||
        entry.user_name !== (link?.shop.username ?? job?.usernames[0]) ||
        (link && String(entry.item_id) !== link.itemId)))
  )
    block("店铺或商品编号不一致");
  if (p.product_status === -1) return { ...info, remoteDeleted: true };
  if (job?.state === "delete_unknown")
    block("删除结果未确认，请先核对远端，禁止重复删除");
  if (![21, 31, 36].includes(p.product_status) || p.publish_status === 3)
    block("请先核实闲鱼已下架且未售出");
  return {
    ...info,
    canDelete:
      publicationEnabled() &&
      !!job?.productId &&
      p.product_status === 21 &&
      [1, 2].includes(p.publish_status ?? 0),
  };
}
export async function removeRemoteDraft(
  id: number,
  expected: string,
  sdk?: Gateway,
) {
  const info = await removalInfo(id, prisma, sdk);
  if (!info.productId || expected !== info.productId) block("商品编号已变更");
  if (info.remoteDeleted) return;
  if (!info.canDelete) block("仅支持删除闲管家草稿或待发布商品");
  const client = sdk ?? configuredXianyuClient();
  const job = await prisma.xianyuPublication.update({
    where: {
      accountId: id,
      version: info.jobVersion,
      productId: expected,
      account: { status: 2, deletedAt: null, updatedAt: info.version },
    },
    data: {
      state: "delete_unknown",
      version: { increment: 1 },
      message: "删除结果待核实",
    },
  });
  const data = {
    accountId: String(id),
    shopId: info.shopId,
    serialNumber: info.serialNumber,
    productId: expected,
    direction: "out",
    source: "admin",
    action: "删除闲管家草稿",
  };
  try {
    await client.deleteDraft(expected);
  } catch (e) {
    const rejected = e instanceof XianyuError && e.rejected;
    if (rejected)
      await prisma.xianyuPublication.updateMany({
        where: { accountId: id, version: job.version },
        data: { state: "delete_rejected", message: "删除被拒绝，已保留账号" },
      });
    await prisma.xianyuSyncLog.create({
      data: {
        ...data,
        result: rejected ? "failed" : "unknown",
        message: rejected ? "删除被拒绝" : "删除结果未知，请核实",
      },
    });
    throw e;
  }
  await prisma.$transaction([
    prisma.xianyuPublication.update({
      where: { accountId: id, version: job.version, state: "delete_unknown" },
      data: { state: "remote_deleted", message: "远端已删除，待完成本地删除" },
    }),
    prisma.xianyuSyncLog.create({ data: { ...data, result: "done" } }),
  ]);
}
export async function detach(
  id: number,
  tx: Prisma.TransactionClient,
  sdk?: Gateway,
) {
  const info = await removalInfo(id, tx, sdk);
  if (info.productId) {
    await tx.xianyuProductMapping.updateMany({
      where: { accountId: id },
      data: { accountId: null, state: "ignored" },
    });
    await tx.xianyuConflict.deleteMany({
      where: { productId: info.productId },
    });
  }
  await tx.xianyuPublication.deleteMany({ where: { accountId: id } });
  await tx.codmAccount.update({
    where: { id, updatedAt: info.version, status: 2 },
    data: { publishShopId: null, xianyuUrl: null },
  });
}
