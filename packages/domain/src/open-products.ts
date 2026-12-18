import { prisma } from "@wuliuqi/db";
import type { Prisma } from "@prisma/client";
import type { AdminAccount } from "@wuliuqi/types";
import {
  adminAccountCreateSchema,
  adminAccountUpdateSchema,
  batchInput,
  productCreate,
  type ProductChange,
  type Permission,
} from "@wuliuqi/validators";
import { plainDescription } from "@wuliuqi/xianyu";
import {
  createAdminAccount,
  updateAdminAccount,
  deleteAdminAccount,
  DomainError,
} from "./admin";
import { asRichText } from "./xianyu";
import { requirePermission, audit, type Caller } from "./platform";

type Tx = Prisma.TransactionClient;
const options = { isolationLevel: "Serializable" as const, timeout: 20000 };
function stale(): never {
  throw new DomainError("STALE", "商品或授权已变化，请重新获取并提交", 409);
}
export function openProduct(a: AdminAccount, permissions: Permission[] = []) {
  return {
    id: a.id,
    version: a.updatedAt!,
    serialNumber: a.serialNumber,
    title: a.title,
    description: plainDescription(a.description),
    price: a.price,
    status: a.status,
    images: a.images,
    attributes: a.attributes,
    xianyuUrl: a.xianyuUrl,
    ...(permissions.includes("email") ? { email: a.email } : {}),
    ...(permissions.includes("cost") ? { costPrice: a.costPrice } : {}),
  };
}
async function active(tx: Tx, who: Caller) {
  if (
    !(await tx.apiDevice.findFirst({
      where: {
        id: who.deviceId,
        permissions: { equals: who.permissions },
        userId: who.actor,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
    }))
  )
    stale();
}
export async function openCreate(who: Caller, body: unknown) {
  requirePermission(who, "edit");
  const input = productCreate.parse(body);
  if (input.status === 1 || input.publishShopId)
    requirePermission(who, "publish");
  return prisma.$transaction(async (tx) => {
    await active(tx, who);
    const created = await createAdminAccount(
      adminAccountCreateSchema.parse({
        ...input,
        description: asRichText(input.description),
      }),
      tx,
    );
    await audit(who, "创建商品", "成功", tx, created.id, {
      after: openProduct(created),
    });
    return openProduct(created, who.permissions);
  }, options);
}
async function before(tx: Tx, c: ProductChange) {
  const a = await tx.codmAccount.findUnique({
    where: { id: c.id, deletedAt: null },
  });
  if (!a || a.updatedAt.toISOString() !== c.version) stale();
  return {
    title: a.title,
    description: plainDescription(a.describe ?? ""),
    price: Number(a.price),
    status: a.status,
    images: a.images ?? [],
    attributes: a.attributes ?? {},
    version: c.version,
  };
}
async function apply(tx: Tx, who: Caller, c: ProductChange) {
  const original = await before(tx, c);
  if (c.action === "delete") {
    await deleteAdminAccount(c.id, undefined, tx);
    await audit(who, "删除账号", "成功", tx, c.id, { before: original });
    return;
  }
  const patch = adminAccountUpdateSchema.parse({
    ...c.patch,
    description:
      c.patch.description === undefined
        ? undefined
        : asRichText(c.patch.description),
  });
  const result = await updateAdminAccount(c.id, patch, undefined, tx);
  await audit(who, "修改商品", "成功", tx, c.id, {
    before: original,
    patch: c.patch,
    version: result.updatedAt!,
  });
  return openProduct(result, who.permissions);
}
export function checkChanges(
  who: Caller,
  changes: ProductChange[],
  batch: boolean,
) {
  if (batch || changes.length > 1) requirePermission(who, "batch");
  for (const c of changes) {
    if (c.action === "delete") requirePermission(who, "delete");
    else
      for (const key of Object.keys(c.patch))
        requirePermission(
          who,
          key === "status" ? "publish" : key === "price" ? "price" : "edit",
        );
  }
}
export async function submitChanges(
  who: Caller,
  raw: ProductChange[],
  batch = false,
) {
  const { changes } = batchInput.parse({ changes: raw });
  checkChanges(who, changes, batch);
  return prisma.$transaction(async (tx) => {
    await active(tx, who);
    const single = changes[0]!;
    if (
      !batch &&
      changes.length === 1 &&
      single.action === "edit" &&
      single.patch.price === undefined
    ) {
      return { product: await apply(tx, who, single) };
    }
    const preview = [];
    for (const c of changes)
      preview.push({ ...c, before: await before(tx, c) });
    const request = await tx.apiApproval.create({
      data: {
        deviceId: who.deviceId,
        changes: preview,
        expiresAt: new Date(Date.now() + 600000),
      },
    });
    await audit(who, "申请确认", "待确认", tx, undefined, {
      id: request.id,
      count: changes.length,
    });
    return {
      approval: {
        id: request.id,
        expiresAt: request.expiresAt,
        changes: who.permissions.includes("products") ? preview : changes,
        state: request.state,
      },
    };
  }, options);
}
export async function approvalStatus(who: Caller, id: string) {
  const row = await prisma.apiApproval.findFirst({
    where: { id, deviceId: who.deviceId },
  });
  if (!row) throw new DomainError("NOT_FOUND", "未找到确认请求", 404);
  return {
    id,
    state:
      row.state === "pending" && row.expiresAt <= new Date()
        ? "expired"
        : row.state,
    expiresAt: row.expiresAt,
  };
}
export async function decideChanges(actor: number, id: string, allow: boolean) {
  return prisma.$transaction(async (tx) => {
    const where = {
      id,
      state: "pending",
      expiresAt: { gt: new Date() },
      device: { userId: actor, revokedAt: null, expiresAt: { gt: new Date() } },
    };
    const request = await tx.apiApproval.findFirst({
      where,
      include: { device: true },
    });
    if (!request) stale();
    const who = {
      actor,
      deviceId: request.deviceId,
      privateRead: false,
      permissions: request.device.permissions as Permission[],
    };
    const result = await tx.apiApproval.updateMany({
      where,
      data: { state: allow ? "applied" : "rejected" },
    });
    if (!result.count) stale();
    await audit(who, "网页确认", allow ? "通过" : "拒绝", tx, undefined, {
      id,
    });
    if (!allow) return [];
    const { changes } = batchInput.parse({
      changes: (request.changes as unknown as ProductChange[]).map((c) =>
        c.action === "delete"
          ? { action: c.action, id: c.id, version: c.version }
          : { action: c.action, id: c.id, version: c.version, patch: c.patch },
      ),
    });
    checkChanges(who, changes, false);
    for (const c of changes) await apply(tx, who, c);
    return changes.map((c) => c.id);
  }, options);
}
