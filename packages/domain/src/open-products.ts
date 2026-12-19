import { prisma } from "@wuliuqi/db";
import type { Prisma } from "@prisma/client";
import type { AdminAccount } from "@wuliuqi/types";
import {
  adminAccountCreateSchema,
  adminAccountUpdateSchema,
  batchInput,
  productCreate,
  publicationRecovery,
  type Permission,
  type ProductChange,
} from "@wuliuqi/validators";
import { DomainError } from "./admin";
import { audit, requirePermission, type Caller } from "./platform";
import {
  createXianyuProduct,
  resumePublication,
  deleteXianyuProduct,
  updateXianyuProduct,
  type Gateway,
} from "./xianyu-sync";
import { deriveAccountStatus, normalizeImages } from "./serializers";

type Tx = Prisma.TransactionClient;
const serializable = {
  isolationLevel: "Serializable" as const,
  timeout: 20000,
};

function stale(): never {
  throw new DomainError("STALE", "商品或授权已变化，请重新获取并提交", 409);
}

export function openProduct(a: AdminAccount, permissions: Permission[] = []) {
  return {
    id: a.id,
    version: a.updatedAt!,
    productId: a.productId,
    itemId: a.itemId,
    shopId: a.shopId,
    shopName: a.shopName,
    serialNumber: a.serialNumber,
    title: a.title,
    description: a.description,
    price: a.price,
    status: a.status,
    productStatus: a.remoteStatus,
    publishStatus: a.publishStatus,
    confirmed: !!a.saleId,
    visibleInShop: a.visibleInShop,
    remoteStatus: a.remoteStatus,
    syncState: a.syncState,
    showInShop: a.showInShop,
    ignored: a.ignored,
    images: a.images,
    attributes: a.attributes,
    xianyuUrl: a.xianyuUrl,
    ...(permissions.includes("email") ? { email: a.email } : {}),
    ...(permissions.includes("cost") && a.costKnown !== false
      ? { costPrice: a.costPrice }
      : {}),
  };
}

async function active(tx: Pick<Tx, "apiDevice">, who: Caller) {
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

export async function openCreate(
  who: Caller,
  body: unknown,
  gateway?: Gateway,
) {
  requirePermission(who, "edit");
  const input = productCreate.parse(body);
  if (input.email !== undefined) requirePermission(who, "email");
  if (input.costPrice !== undefined) requirePermission(who, "cost");
  if (input.publishNow || input.showInShop) {
    requirePermission(who, "publish");
  }
  await active(prisma, who);
  const created = await createXianyuProduct(
    adminAccountCreateSchema.parse(input),
    who.actor,
    gateway,
    "device/" + who.deviceId,
  );
  await audit(who, "创建商品", "成功", prisma, created.id, {
    after: openProduct(created),
  });
  return openProduct(created, who.permissions);
}

export async function openResume(
  who: Caller,
  id: string,
  body: unknown,
  gateway?: Gateway,
) {
  requirePermission(who, "edit");
  const patch = publicationRecovery.parse(body);
  const owner = "device/" + who.deviceId;
  const op = await prisma.publicationRequest.findFirst({
    where: { id, owner, actor: who.actor },
  });
  if (!op?.pending) throw new DomainError("NOT_FOUND", "没有可恢复的操作", 404);
  const fields = op.pending as Record<string, unknown>;
  if (patch.email !== undefined || fields.mailboxId !== undefined)
    requirePermission(who, "email");
  if (fields.costPrice !== undefined) requirePermission(who, "cost");
  if (fields.publishNow || fields.showInShop) requirePermission(who, "publish");
  if (patch.productId) requirePermission(who, "products");
  await active(prisma, who);
  const p = await resumePublication(id, owner, patch, gateway);
  await audit(who, "恢复发布", "成功", prisma, p.id, { id });
  return openProduct(p, who.permissions);
}
async function beforeSnapshot(tx: Pick<Tx, "xianyuProduct">, c: ProductChange) {
  const p = await tx.xianyuProduct.findUnique({ where: { id: c.id } });
  if (!p || p.updatedAt.toISOString() !== c.version) stale();
  return {
    productId: p.productId,
    title: p.title,
    description: p.description,
    price: Number(p.price),
    status: deriveAccountStatus(p.remoteStatus, p.confirmedAt),
    remoteStatus: p.remoteStatus,
    showInShop: p.showInShop,
    ignored: p.ignored,
    images: normalizeImages(p.images),
    attributes: p.attributes ?? {},
    version: c.version,
  };
}

async function applyChange(who: Caller, c: ProductChange, gateway?: Gateway) {
  const original = await beforeSnapshot(prisma, c);
  if (c.action === "delete") {
    await deleteXianyuProduct(c.id, who.actor, gateway, c.version);
    await audit(who, "申请删除商品", "待核实", prisma, c.id, {
      before: original,
    });
    return;
  }
  const patch = adminAccountUpdateSchema.parse({
    ...c.patch,
    version: c.version,
  });
  const result = await updateXianyuProduct(c.id, patch, who.actor, gateway);
  await audit(who, "修改商品", "成功", prisma, c.id, {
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
          key === "status" || key === "showInShop"
            ? "publish"
            : key === "price"
              ? "price"
              : key === "costPrice"
                ? "cost"
                : key === "email"
                  ? "email"
                  : "edit",
        );
  }
}

export async function submitChanges(
  who: Caller,
  raw: ProductChange[],
  batch = false,
  gateway?: Gateway,
) {
  const { changes } = batchInput.parse({ changes: raw });
  checkChanges(who, changes, batch);
  await active(prisma, who);

  const single = changes[0]!;
  if (
    !batch &&
    changes.length === 1 &&
    single.action === "edit" &&
    single.patch.price === undefined
  ) {
    return { product: await applyChange(who, single, gateway) };
  }

  return prisma.$transaction(async (tx) => {
    await active(tx, who);
    const preview = [];
    for (const c of changes) {
      preview.push({ ...c, batch, before: await beforeSnapshot(tx, c) });
    }
    const request = await tx.apiApproval.create({
      data: {
        deviceId: who.deviceId,
        changes: preview,
        expiresAt: new Date(Date.now() + 600_000),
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
  }, serializable);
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

export async function decideChanges(
  actor: number,
  id: string,
  allow: boolean,
  gateway?: Gateway,
) {
  const { who, changes } = await prisma.$transaction(async (tx) => {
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

    const caller: Caller = {
      actor,
      deviceId: request.deviceId,
      privateRead: false,
      permissions: request.device.permissions as Permission[],
    };

    const parsed = batchInput.parse({
      changes: (request.changes as unknown as ProductChange[]).map((c) =>
        c.action === "delete"
          ? { action: c.action, id: c.id, version: c.version }
          : { action: c.action, id: c.id, version: c.version, patch: c.patch },
      ),
    });

    if (allow) {
      checkChanges(
        caller,
        parsed.changes,
        (request.changes as { batch?: boolean }[]).some(
          (c) => c.batch === true,
        ),
      );
      for (const c of parsed.changes) {
        await beforeSnapshot(tx, c);
      }
    }

    const result = await tx.apiApproval.updateMany({
      where,
      data: { state: allow ? "processing" : "rejected" },
    });
    if (!result.count) stale();

    await audit(caller, "网页确认", allow ? "通过" : "拒绝", tx, undefined, {
      id,
    });

    return { who: caller, changes: allow ? parsed.changes : [] };
  }, serializable);

  if (!allow) return [];
  const completed: number[] = [];
  const failed: number[] = [];
  for (const c of changes) {
    try {
      await active(prisma, who);
      await applyChange(who, c, gateway);
      completed.push(c.id);
    } catch {
      failed.push(c.id);
    }
  }
  const state = failed.length
    ? completed.length
      ? "partial"
      : "failed"
    : "applied";
  await prisma.apiApproval.update({ where: { id }, data: { state } });
  await audit(who, "执行审批", state, prisma, undefined, {
    id,
    completed,
    failed,
  });
  if (failed.length)
    throw new DomainError(
      "APPROVAL_RESULT",
      `已提交 ${completed.join("、") || "无"}，未确认 ${failed.join("、")}，请查看商品及操作日志`,
      409,
    );
  return completed;
}
