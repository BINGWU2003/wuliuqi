import { randomUUID } from "node:crypto";
import type { XianyuSync, XianyuTask } from "@prisma/client";
import { prisma } from "@wuliuqi/db";
import { XianyuError } from "@wuliuqi/xianyu";
import { DomainError } from "./admin";
import { configuredXianyuClient } from "./gateway";
import { publish, reconcile, type Decision, type Gateway } from "./reconcile";
import { publicationEnabled } from "./publication";
import { alertInbox, record } from "./history";

const settings = prisma.xianyuSync,
  tasks = prisma.xianyuTask;
type Options = Pick<
  XianyuSync,
  "enabled" | "push" | "incremental" | "full" | "ai" | "minutes" | "retries"
>;
export async function syncSettings() {
  return (
    (await settings.findUnique({ where: { id: 1 } })) ?? {
      enabled: false,
      push: true,
      incremental: true,
      full: true,
      ai: true,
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
    minutes,
    retries,
    cursor,
    fullDay,
  } = await syncSettings();
  const [history, errors, conflicts, queued] = await Promise.all([
    tasks.findMany({ orderBy: { updatedAt: "desc" }, take: 60 }),
    tasks.findMany({
      where: { state: "failed" },
      orderBy: { updatedAt: "desc" },
      take: 50,
    }),
    prisma.xianyuConflict.findMany({ orderBy: { updatedAt: "asc" }, take: 50 }),
    tasks.count({ where: { state: "queued" } }),
  ]);
  return {
    alerts: await alertInbox(),
    options: { enabled, push, incremental, full, ai, minutes, retries },
    cursor,
    fullDay,
    history,
    errors,
    conflicts,
    queued,
  };
}
export async function saveSyncOptions(options: Options, actor?: number) {
  if (options.enabled && !publicationEnabled())
    throw new DomainError("DISABLED", "请先开启闲鱼写入", 409);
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
function day(seconds: number) {
  return new Date((seconds + 8 * 3600) * 1000).toISOString().slice(0, 10);
}
async function schedule(
  s: Options & { cursor: number; fullDay: string },
  manual?: "full" | "incremental",
) {
  const end = Math.floor(Date.now() / 1000);
  for (const source of ["full", "incremental"] as const) {
    if (
      manual
        ? manual !== source
        : !s[source] ||
          (source === "full"
            ? s.fullDay === day(end)
            : s.cursor + s.minutes * 60 > end)
    )
      continue;
    if (
      await tasks.findFirst({
        where: { source, productId: null, state: { in: ["queued", "failed"] } },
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
  // One durable retry budget per admin operation, independent of CAS versions.
  await prisma.$executeRaw`INSERT INTO xianyu_tasks (id,source,product_id,updated_at,due,attempts)
    SELECT 'pub/' || account_id || '/' || operation_id,'publication',product_id,now() AT TIME ZONE 'UTC',now() AT TIME ZONE 'UTC',CASE WHEN state='failed' THEN 1 ELSE 0 END
    FROM xianyu_publications
    WHERE state IN ('queued','pending','failed','conflict')
    AND (state<>'failed' OR (SELECT retries FROM xianyu_sync WHERE id=1)>0)
    AND (product_id IS NOT NULL OR state IN ('queued','failed'))
    ON CONFLICT DO NOTHING`;
}
async function scan(t: XianyuTask, sdk: Gateway) {
  const end = t.end!;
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
    if (ids.length)
      await tx.xianyuTask.createMany({
        data: ids.map((productId) => ({
          due: new Date(),
          source: t.source,
          id: t.id + "/" + productId,
          productId,
        })),
        skipDuplicates: true,
      });
    if (more) {
      await tx.xianyuTask.update({
        where: { id: t.id },
        data: { page: { increment: 1 }, attempts: 0, due: new Date() },
      });
      return;
    }
    if (t.source === "full") {
      await tx.$executeRaw`INSERT INTO xianyu_tasks(id,source,product_id,updated_at,due)
SELECT DISTINCT ${t.id}::text || '/' || product_id,'full',product_id,now() AT TIME ZONE 'UTC',now() AT TIME ZONE 'UTC' FROM xianyu_product_mappings ON CONFLICT DO NOTHING`;
      await tx.xianyuSync.update({
        where: { id: 1 },
        data: { fullDay: day(end) },
      });
    } else
      await tx.xianyuSync.update({ where: { id: 1 }, data: { cursor: end } });
    await tx.xianyuTask.update({
      where: { id: t.id },
      data: {
        state: "done",
        message: "已扫描列表 " + result.count + " 件，详情分别核对",
      },
    });
  });
}
type Run = {
  mapping?: string;
  actor?: number;
  manual?: "incremental" | "full";
  resolution?: Decision & { productId: string };
  pushOnly?: boolean;
};
export async function runSync(input: Run = {}, gateway?: Gateway) {
  const s = await syncSettings();
  if (!s.enabled || !publicationEnabled() || (input.pushOnly && !s.push)) {
    if (input.manual || input.resolution)
      throw new DomainError("PAUSED", "同步已暂停", 409);
    return 0;
  }
  const lease = randomUUID(),
    deadline = Date.now() + 18000;
  const claimed = await settings.updateMany({
    where: {
      id: 1,
      enabled: true,
      OR: [{ lease: null }, { until: { lt: new Date() } }],
    },
    data: { lease, until: new Date(Date.now() + 150000) },
  });
  if (!claimed.count) {
    if (input.manual || input.resolution)
      throw new DomainError("BUSY", "已有同步任务运行中，请稍后操作", 409);
    return 0;
  }
  try {
    const sdk = gateway ?? configuredXianyuClient();
    if (input.resolution) {
      const { productId, version } = input.resolution;
      const conflict = await prisma.xianyuConflict.findUnique({
        where: { productId },
      });
      if (
        conflict?.version !== version ||
        conflict.fields.some((f) => !input.resolution?.choices[f])
      )
        throw new DomainError("STALE", "请刷新并选择一个同步方向", 409);
      const message = await reconcile(
        productId,
        sdk,
        input.resolution,
        input.actor,
      );
      await tasks.create({
        data: { source: "resolve", productId, state: "done", message },
      });
      return 1;
    }
    if (!input.pushOnly && !input.mapping) await schedule(s, input.manual);
    if (input.manual && input.actor)
      await record(prisma, input.actor, "发起手动扫描", undefined, {
        mode: input.manual,
      });
    let count = 0;
    while (count < 40 && Date.now() < deadline) {
      const current = await settings.findUnique({ where: { id: 1 } });
      if (!current?.enabled || current.lease !== lease) break;
      const t = await tasks.findFirst({
        where: {
          state: "queued",
          due: { lte: new Date() },
          productId: input.mapping,
          source: input.mapping
            ? "mapping"
            : input.pushOnly
              ? { equals: "push" }
              : !current.push
                ? { not: "push" }
                : undefined,
        },
        orderBy: [{ due: "asc" }, { createdAt: "asc" }],
      });
      if (!t || (t.source === "push" && !current.push)) break;
      try {
        if (t.productId || t.source === "publication") {
          let message: string;
          if (t.source === "publication") {
            const [, account, operationId] = t.id.split("/");
            const job = await prisma.xianyuPublication.findUnique({
              where: { accountId: BigInt(account!) },
            });
            if (
              !job ||
              job.operationId !== operationId ||
              ["confirmed", "cancelled"].includes(job.state)
            )
              message = "任务已结束或被新版本替代";
            else if (job.productId)
              message = await reconcile(job.productId, sdk);
            else if (["queued", "failed"].includes(job.state))
              message = await publish(Number(account), sdk, job.version);
            else throw new DomainError("CHECK", "请在同步日志中核对创建结果");
          } else message = await reconcile(t.productId!, sdk);
          await tasks.updateMany({
            where: { id: t.id, state: "queued" },
            data: { state: "done", message },
          });
        } else await scan(t, sdk);
      } catch (e) {
        const message =
          e instanceof DomainError || e instanceof XianyuError
            ? e.message
            : "同步异常，请稍后重试";
        await tasks.updateMany({
          where: { id: t.id, state: "queued" },
          data: {
            state:
              t.attempts >= Math.min(3, current.retries) ? "failed" : "queued",
            attempts: { increment: 1 },
            due: new Date(Date.now() + 30000 * 2 ** t.attempts),
            message,
          },
        });
      }
      count++;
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
            { accountId: account },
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
export async function systemSyncFailure(action: string) {
  await prisma.xianyuSyncLog.create({
    data: { source: "system", direction: "system", action, result: "failed" },
  });
}
