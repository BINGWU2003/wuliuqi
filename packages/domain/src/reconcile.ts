import { createHash } from "node:crypto";
import { prisma } from "@wuliuqi/db";
import { plainDescription } from "@wuliuqi/xianyu";
import {
  DomainError,
  assertAccountEmailForWrite,
  syncEmailBindStatusFromAccounts,
} from "./admin";
import { stageListings, asRichText, itemIdFromLink } from "./xianyu";
import { configuredXianyuClient, remoteFields } from "./gateway";
import { processPublication, publicationEnabled } from "./publication";
import { record, snapshot } from "./history";

export type Gateway = ReturnType<typeof configuredXianyuClient>;
type Fields = ReturnType<typeof remoteFields>;
export type Decision = {
  version: string;
  choices: Record<string, "local" | "remote">;
};
const keys = [
  "title",
  "description",
  "priceCents",
  "images",
  "status",
] as const;
const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
function normalize(s: number) {
  return [21, 31, 36].includes(s) ? 31 : s;
}
function stop(message: string): never {
  throw new DomainError("SYNC", message, 409);
}
export function mergeFields(
  base: Fields | null,
  local: Fields,
  remote: Fields,
  decision?: Decision,
) {
  const merged = { ...remote },
    fields: string[] = [];
  for (const k of keys) {
    if (same(local[k], remote[k])) continue;
    if (base && same(local[k], base[k])) continue;
    if (!base || !same(remote[k], base[k])) {
      if (!decision?.choices[k]) {
        fields.push(k);
        continue;
      }
      if (decision.choices[k] === "remote") continue;
    }
    Object.assign(merged, { [k]: local[k] });
  }
  return { merged, fields };
}

export async function reconcile(
  productId: string,
  sdk: Gateway,
  decision?: Decision,
  actor?: number,
): Promise<string> {
  const job = await prisma.xianyuPublication.findUnique({
    where: { productId },
  });
  const d = await sdk.detail(productId);
  if (job?.state === "pending" && ![-1, 23, 33].includes(d.product_status)) {
    const result = await processPublication(
      Number(job.accountId),
      "check",
      sdk,
      job.version,
    );
    if (result === "confirmed") return "发布已确认";
    stop("等待发布结果，请核对发布记录");
  }
  if (job && ["creating", "running", "unknown"].includes(job.state))
    stop("发布处理中或结果未知，请核对发布记录");

  const links = await prisma.xianyuProductMapping.findMany({
    where: { productId },
    include: { shop: true },
    orderBy: { shopId: "asc" },
  });
  const first = links[0],
    rows = d.publish_shop ?? [];
  if (links.some((l) => l.remoteTime > BigInt(d.update_time)))
    stop("详情版本落后，等待回查");
  if (!links.some((l) => l.accountId)) {
    if (job) {
      if (["queued", "failed"].includes(job.state))
        return publish(Number(job.accountId), sdk, job.version);
      stop("发布关联待核对");
    }
    if (!rows.length || !rows.some((r) => r.item_id && r.item_id !== "0"))
      return "暂无刊登";
    const shops = await sdk.shops();
    const staged = await stageListings(
      rows.map((row) => {
        const matches = shops.filter((s) => s.user_name === row.user_name);
        const shop = matches[0];
        if (
          matches.length !== 1 ||
          !shop?.is_valid ||
          !row.item_id ||
          row.item_id === "0"
        )
          stop("店铺授权或商品编号异常");
        return {
          productId,
          itemId: String(row.item_id),
          updated: d.update_time,
          shop: {
            id: shop.authorize_id,
            name: shop.shop_name || shop.user_name,
            username: shop.user_name,
            valid: true,
          },
          ...remoteFields(d, row),
        };
      }),
    );
    if (
      staged.some(
        (s) =>
          s.state === "conflict" &&
          s.serialNumber &&
          !s.differences.includes("重复链接"),
      )
    )
      return reconcile(productId, sdk);
    if (staged.some((s) => s.state === "conflict"))
      return "重复链接，请核对导入记录";
    return "已核对导入记录";
  }
  const accountId = first?.accountId;
  if (
    !accountId ||
    links.some((l) => l.accountId !== accountId) ||
    (job && job.accountId !== accountId)
  )
    stop("多店铺关联不一致");
  const a = await prisma.codmAccount.findUniqueOrThrow({
    where: { id: accountId },
    include: { publication: true, xianyuMappings: true },
  });
  if (
    a.xianyuMappings.some((l) => l.productId !== productId) ||
    a.publication?.version !== job?.version ||
    (a.publication?.productId && a.publication.productId !== productId)
  )
    stop("商品关联或发布版本已变化");
  const sold = [23, 33].includes(d.product_status);
  const terminal =
    sold || d.product_status === -1 || a.deletedAt !== null || a.status === 3;
  const active = job && !["cancelled", "confirmed"].includes(job.state);
  const local: Fields = {
    title: a.title.trim(),
    description: plainDescription(a.describe ?? ""),
    images: Array.isArray(a.images)
      ? a.images.filter((v): v is string => typeof v === "string")
      : [],
    priceCents: Math.round(Number(a.price) * 100),
    status: (active ? job.target : a.status) === 1 ? 22 : 31,
  };
  const base = first.snapshot as Fields | null;
  if (base) base.status = normalize(base.status);
  const remote = { ...local, status: normalize(d.product_status) };
  if (!terminal) {
    const duplicates = await prisma.codmAccount.findMany({
      where: {
        id: { not: accountId },
        OR: links.map((l) => ({ xianyuUrl: { contains: l.itemId } })),
      },
      select: { xianyuUrl: true },
    });
    if (
      duplicates.some((other) =>
        links.some((l) => l.itemId === itemIdFromLink(other.xianyuUrl)),
      )
    )
      stop("商品链接对应多个账号，请先处理重复关联");
    if (
      ![21, 22, 31, 36].includes(d.product_status) ||
      d.stock !== 1 ||
      (d.product_status === 22 &&
        d.publish_status !== undefined &&
        d.publish_status !== 3)
    )
      stop("请核对库存或发布状态");
    if (
      !links.some((l) => l.itemId === itemIdFromLink(a.xianyuUrl)) ||
      rows.length !== links.length
    )
      stop("店铺范围或商品链接变化");
    for (const [i, l] of links.entries()) {
      const row = rows.find(
        (r) =>
          r.user_name === l.shop.username && String(r.item_id) === l.itemId,
      );
      if (!row || !l.shop.valid) stop("店铺或商品编号不一致");
      const f = remoteFields(d, row);
      f.status = normalize(f.status);
      if (i && keys.some((k) => !same(remote[k], f[k])))
        stop("店铺间内容不一致，请人工核对");
      Object.assign(remote, f);
    }
    if (first.state === "draft" && !job) {
      await prisma.xianyuProductMapping.updateMany({
        where: {
          productId,
          state: "draft",
          remoteTime: { lte: BigInt(d.update_time) },
        },
        data: { remote, remoteTime: BigInt(d.update_time) },
      });
      return "草稿待完善";
    }
    if (
      !remote.title ||
      remote.title.includes("<") ||
      remote.title.length > 255 ||
      remote.priceCents <= 0 ||
      remote.priceCents > 9999999999 ||
      remote.images.some(
        (url) => !/^https:\/\/[\w.-]+\//i.test(url) || url.includes("<"),
      )
    )
      stop("请核对标题、售价和图片");
  }
  const version = createHash("sha256")
    .update(
      JSON.stringify([
        accountId.toString(),
        a.updatedAt,
        job?.version,
        d.update_time,
        base,
        local,
        remote,
      ]),
    )
    .digest("hex");
  if (!terminal && decision && version !== decision.version)
    stop("商品已变化，请重新同步后裁决");
  const { merged, fields } = mergeFields(base, local, remote, decision);
  const status =
    sold || a.status === 3 ? 3 : terminal || merged.status !== 22 ? 2 : 1;
  const outbound = terminal
    ? d.product_status === 22
    : keys.some((k) => !same(merged[k], remote[k]));
  const transaction = await prisma.$transaction(
    async (tx) => {
      const current = await tx.codmAccount.findUniqueOrThrow({
        where: { id: accountId },
        include: {
          publication: true,
          xianyuMappings: { orderBy: { shopId: "asc" } },
        },
      });
      if (
        +current.updatedAt !== +a.updatedAt ||
        current.publication?.version !== job?.version ||
        current.publication?.state !== job?.state ||
        !same(
          current.xianyuMappings.map((l) => l.updatedAt),
          links.map((l) => l.updatedAt),
        )
      )
        stop("商品已更新，等待重新同步");
      const where = { productId };
      const remoteTime = BigInt(d.update_time);
      if (!terminal && fields.length) {
        const data = { version, fields, baseline: base ?? {}, local, remote };
        await tx.xianyuConflict.upsert({
          where,
          create: { productId, ...data },
          update: data,
        });
        await tx.xianyuProductMapping.updateMany({
          where,
          data: { remote, remoteTime, state: "conflict" },
        });
        if (job && job.state !== "conflict")
          await tx.xianyuPublication.update({
            where,
            data: { state: "conflict", message: "请在同步中心裁决" },
          });
        if (remote.status !== 22 && a.status === 1) {
          const stopped = await tx.codmAccount.update({
            where: { id: accountId },
            data: { status: 2 },
          });
          await record(
            tx,
            actor,
            "冲突保护下架",
            Number(accountId),
            { productId, before: snapshot(a), after: snapshot(stopped) },
            "sync",
          );
          return "重新核对下架冲突";
        }
        return "字段冲突";
      }
      if (outbound && !publicationEnabled()) stop("写入未启用");
      if (status === 1 && a.status !== 1)
        await assertAccountEmailForWrite(tx, a.email, Number(accountId));
      const nextStatus = outbound && status === 1 ? 2 : status;
      if (
        a.status !== nextStatus ||
        (!terminal && keys.some((k) => !same(local[k], merged[k])))
      ) {
        const updated = await tx.codmAccount.update({
          where: { id: accountId },
          data: {
            status: nextStatus,
            ...(sold ? { email: null } : {}),
            ...(!terminal
              ? {
                  title: merged.title,
                  price: (merged.priceCents / 100).toFixed(2),
                  images: merged.images,
                  ...(local.description !== merged.description
                    ? { describe: asRichText(merged.description) }
                    : {}),
                }
              : {}),
          },
        });
        await record(
          tx,
          actor,
          sold ? "闲鱼售出" : "闲鱼同步更新",
          Number(accountId),
          { productId, before: snapshot(a), after: snapshot(updated) },
          "sync",
        );
        if (sold && a.email) await syncEmailBindStatusFromAccounts(tx, a.email);
      }
      if (decision)
        await record(tx, actor, "裁决字段冲突", Number(accountId), {
          productId,
          choices: decision.choices,
          version,
        });
      await tx.xianyuConflict.deleteMany({ where });
      const baseline = terminal ? { ...local, status: 31 } : remote;
      await tx.xianyuProductMapping.updateMany({
        where,
        data: {
          remote,
          remoteTime,
          snapshot: baseline,
          state: status === 1 ? "matched" : "offline",
        },
      });
      const data = {
        target: status,
        remoteTime,
        state: outbound ? "queued" : "confirmed",
        syncContent: outbound && !terminal,
        message: null,
        usernames: links.map((l) => l.shop.username),
      };
      if (
        outbound ||
        (job &&
          (job.state !== "confirmed" ||
            job.target !== status ||
            job.remoteTime !== remoteTime))
      ) {
        const saved = await tx.xianyuPublication.upsert({
          where: { accountId },
          create: { accountId, productId, ...data },
          update: { ...data, version: { increment: 1 } },
        });
        if (outbound) return saved.version;
      }
      return sold ? "已售，已停止销售" : terminal ? "已停止销售" : "已核对";
    },
    { isolationLevel: "Serializable" },
  );
  if (transaction === "重新核对下架冲突")
    return reconcile(productId, sdk, undefined, actor);
  return typeof transaction === "number"
    ? publish(Number(accountId), sdk, transaction)
    : transaction;
}

export async function publish(id: number, sdk: Gateway, version: number) {
  const result = await processPublication(id, "retry", sdk, version);
  if (result !== "confirmed" && result !== "cancelled")
    stop("未确认，请核对发布记录");
  return "已同步至闲鱼";
}
