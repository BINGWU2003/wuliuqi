import type { Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { prisma } from "@wuliuqi/db";
import { ACCOUNT_STATUS } from "@wuliuqi/types";
import {
  createXianyuClient,
  mockEnabled,
  mockProfile,
  publicationProfile,
  publicContent,
  XianyuError,
  type ProductDetail,
} from "@wuliuqi/xianyu";
import { DomainError } from "./admin";
import { record } from "./history";
import { configuredXianyuClient, remoteFields } from "./gateway";
import type { AccountRecord } from "./serializers";

type Gateway = ReturnType<typeof createXianyuClient>;
export const publicationEnabled = () =>
  mockEnabled() || process.env.XIANYU_WRITE_ENABLED === "true";
const enabled = publicationEnabled;

export async function queuePublication(
  tx: Prisma.TransactionClient,
  account: AccountRecord,
  operation: "save" | "status" | "sell" | "archive",
  selection?: string[],
) {
  if (!enabled() && operation !== "archive" && !selection) return account;
  const accountId = account.id;
  const previous = await tx.xianyuPublication.findUnique({
    where: { accountId },
  });
  const links = await tx.xianyuProductMapping.findMany({
    where: { accountId },
    include: { shop: true },
  });
  const target = account.status;
  if (selection) {
    if (previous?.productId || links.length)
      throw new DomainError(
        "FIXED_SHOPS",
        "已关联商品沿用原店铺，不能直接改绑",
        409,
      );
    selectedProfile(selection);
  }
  if (!enabled() && operation !== "archive") return account;
  const listing = target === ACCOUNT_STATUS.listed;
  if (!previous && !links.length && !listing) return account;
  // Completing an imported draft must not take a live App listing down.
  if (
    !previous &&
    operation === "save" &&
    !listing &&
    links.every((link) => link.state === "draft")
  )
    return account;
  if (
    previous &&
    ["creating", "unknown", "running"].includes(previous.state) &&
    operation !== "sell"
  )
    throw new DomainError(
      "BUSY",
      "上次闲鱼操作尚未确认，请先核对发布记录",
      409,
    );
  if (previous?.state === "pending" && (listing || operation === "save"))
    throw new DomainError("BUSY", "请先在闲鱼管理中核对上次发布结果", 409);
  const productId = previous?.productId ?? links[0]?.productId ?? null;
  const conflict =
    links.some(
      (link) => link.productId !== productId || link.state === "conflict",
    ) ||
    (!productId && Boolean(account.xianyuUrl));
  const usernames = previous?.usernames.length
    ? previous.usernames
    : links.map((l) => l.shop.username);
  const state =
    (conflict && listing) || links.some((l) => l.productId !== productId)
      ? "conflict"
      : !productId && !listing
        ? "cancelled"
        : "queued";
  const data = {
    operationId: randomUUID(),
    syncContent: operation === "save" && !!productId && !conflict,
    target,
    productId,
    usernames,
    remoteTime:
      links.find(
        (link) => link.state === "matched" && link.productId === productId,
      )?.remoteTime ??
      previous?.remoteTime ??
      links[0]?.remoteTime ??
      null,
    state,
    message:
      state === "conflict"
        ? "请核对商品链接和导入冲突"
        : !enabled() && state === "queued"
          ? "写入未启用，需核对闲鱼下架状态"
          : null,
  };
  await tx.xianyuPublication.upsert({
    where: { accountId },
    create: { accountId, ...data },
    update: { ...data, version: { increment: 1 } },
  });
  if (listing) {
    return await tx.codmAccount.update({
      where: { id: accountId },
      data: { status: ACCOUNT_STATUS.unlisted },
    });
  }
  return account;
}

function profile() {
  if (mockEnabled()) return mockProfile;
  try {
    return publicationProfile.parse(
      JSON.parse(process.env.XIANYU_PUBLISH_PROFILE ?? ""),
    );
  } catch {
    throw new DomainError("PROFILE", "请配置闲鱼发布类目、地区和默认店铺", 503);
  }
}

function selectedProfile(ids: string[]) {
  const config = profile();
  if (!ids.length) return config;
  const shops = config.shops.filter((shop) => ids.includes(shop.authorize_id));
  if (shops.length !== ids.length)
    throw new DomainError(
      "INVALID_SHOP",
      "选中的发布店铺已失效，请重新选择",
      409,
    );
  return { ...config, shops };
}

export async function publicationOptions(id?: number, gateway?: Gateway) {
  if (!enabled()) return { enabled: false, locked: false, shops: [] };
  const account = id
    ? await prisma.codmAccount.findUnique({
        where: { id, deletedAt: null },
        select: {
          publishShopIds: true,
          publication: true,
          xianyuMappings: { include: { shop: true } },
        },
      })
    : null;
  if (id && !account) throw new DomainError("NOT_FOUND", "账号未找到", 404);
  if (
    account &&
    (account.xianyuMappings.length || account.publication?.productId)
  ) {
    const names = account.xianyuMappings.map((link) => link.shop.name);
    return {
      enabled: true,
      locked: true,
      shops: (names.length
        ? names
        : (account.publication?.usernames ?? [])
      ).map((name) => ({ id: name, name, valid: true, selected: true })),
    };
  }
  const config = profile();
  const shops = await (gateway ?? configuredXianyuClient()).shops();
  const ids = account?.publishShopIds ?? [];
  return {
    enabled: true,
    locked: false,
    shops: config.shops.map(({ authorize_id: id }) => {
      const shop = shops.find((s) => s.authorize_id === id);
      return {
        id,
        name: shop?.shop_name || shop?.user_name || id,
        valid: !!shop?.is_valid,
        selected: ids.length ? ids.includes(id) : true,
      };
    }),
  };
}
function differs(
  d: ProductDetail,
  names: string[],
  content: ReturnType<typeof publicContent>,
) {
  return (
    d.price !== content.price ||
    names.some((name) => {
      const shop = d.publish_shop?.find((s) => s.user_name === name);
      return (
        !shop ||
        (shop.title || d.title) !== content.title ||
        shop.content?.trim() !== content.content ||
        JSON.stringify(shop.images) !== JSON.stringify(content.images)
      );
    })
  );
}
function stateError(message: string): never {
  throw new DomainError("CONFLICT", message, 409);
}

const staleAfter = 120_000;

// A lost create response cannot be retried safely. Verify the candidate before
// attaching its ID. Recovery never calls a remote write endpoint.
export async function recoverPublication(
  id: number,
  version: number,
  candidate?: string,
  gateway?: Gateway,
  actor?: number,
) {
  if (!enabled()) throw new DomainError("DISABLED", "闲鱼写入未启用", 409);
  const accountId = BigInt(id);
  const job = await prisma.xianyuPublication.findUnique({
    where: { accountId },
    include: { account: true },
  });
  if (!job || job.version !== version) stateError("记录已更新，请刷新");
  const stale = Date.now() - job.updatedAt.getTime() >= staleAfter;
  if (
    job.state !== "unknown" &&
    !(stale && ["running", "creating", "pending"].includes(job.state))
  )
    stateError("当前任务不可恢复，请先核对状态");
  let productId = job.productId;
  let remoteTime = job.remoteTime;
  if (!productId && job.state !== "running") {
    if (!candidate) stateError("请填写已核实的管家商品 ID");
    const sdk = gateway ?? configuredXianyuClient();
    const d = await sdk.detail(candidate);
    const a = job.account;
    const expected = publicContent({
      title: a.title,
      description: a.describe ?? "",
      images: Array.isArray(a.images)
        ? a.images.filter((v): v is string => typeof v === "string")
        : [],
      price: Number(a.price),
    });
    if (
      !job.usernames.length ||
      d.product_id !== candidate ||
      d.stock !== 1 ||
      ![21, 22, 31, 36].includes(d.product_status) ||
      d.publish_shop?.length !== job.usernames.length ||
      differs(d, job.usernames, expected)
    )
      stateError("商品内容、状态或店铺不一致，未关联");
    if (
      await prisma.xianyuProductMapping.findFirst({
        where: { productId: candidate, accountId: { not: accountId } },
      })
    )
      stateError("该管家商品已关联其他账号");
    productId = candidate;
    remoteTime = BigInt(d.update_time);
  }
  await prisma.$transaction(async (tx) => {
    const changed = await tx.xianyuPublication.updateMany({
      where: { accountId, version, state: job.state, updatedAt: job.updatedAt },
      data: {
        version: { increment: 1 },
        operationId: randomUUID(),
        productId,
        remoteTime,
        state: "queued",
        message: "恢复成功，请核对后重新提交",
      },
    });
    if (!changed.count) stateError("任务状态已变化，请刷新");
    if (actor)
      await record(tx, actor, "恢复发布任务", id, { productId, version });
  });
}

export async function processPublication(
  id: number,
  mode: "auto" | "check" | "retry" = "auto",
  gateway?: Gateway,
  expectedVersion?: number,
  actor?: number,
) {
  if (!enabled()) return;
  const accountId = BigInt(id);
  const job = await prisma.xianyuPublication.findUnique({
    where: { accountId },
    include: { account: true },
  });
  if (!job) return;
  if (
    (await prisma.xianyuSync.findUnique({ where: { id: 1 } }))?.enabled ===
    false
  )
    return job.state;
  if (expectedVersion !== undefined && expectedVersion !== job.version)
    stateError("记录已更新，请刷新");
  const allowed =
    mode === "check"
      ? ["pending"]
      : mode === "retry"
        ? ["failed", "queued"]
        : ["queued"];
  if (!allowed.includes(job.state)) return job.state;
  const { account, target } = job;
  const version = job.version + 1;
  if (
    (account.deletedAt || account.status === ACCOUNT_STATUS.sold) &&
    target === ACCOUNT_STATUS.listed
  )
    stateError("回收站账号不能上架");
  const lock = { accountId, version, state: "running" };
  const claim = await prisma.$transaction(async (tx) => {
    const result = await tx.xianyuPublication.updateMany({
      where: {
        accountId,
        version: job.version,
        state: job.state,
        operationId: job.operationId,
      },
      data: { state: "running", message: null, version },
    });
    if (result.count && actor)
      await record(
        tx,
        actor,
        mode === "check" ? "核对发布结果" : "重试发布",
        id,
        { version, productId: job.productId },
      );
    return result;
  });
  if (!claim.count) return "running";
  let productId = job.productId;
  let usernames = job.usernames;
  let phase = "read";
  const listing = target === ACCOUNT_STATUS.listed;
  const finish = async (state: string, message: string | null = null) => {
    await prisma.xianyuPublication.updateMany({
      where: { accountId, version, state: { in: ["running", "creating"] } },
      data: { state, message },
    });
    return state;
  };
  try {
    const sdk = gateway ?? configuredXianyuClient();
    const input = {
      title: account.title,
      description: account.describe ?? "",
      price: Number(account.price),
      images: Array.isArray(account.images)
        ? account.images.filter((x): x is string => typeof x === "string")
        : [],
    };
    const expected = listing ? publicContent(input) : null;
    const shops = listing ? await sdk.shops() : [];
    if (!productId) {
      if (!expected || mode === "check") return finish("cancelled");
      const config = selectedProfile(account.publishShopIds);
      usernames = config.shops.map(
        (s) =>
          shops.find(
            (shop) => shop.authorize_id === s.authorize_id && shop.is_valid,
          )?.user_name ?? "",
      );
      if (usernames.some((name) => !name))
        return finish("failed", "店铺授权失效或未找到");
      const creating = await prisma.xianyuPublication.updateMany({
        where: lock,
        data: { state: "creating", usernames },
      });
      if (!creating.count) return "cancelled";
      phase = "create";
      const created = await sdk.create(input, config, shops);
      productId = created.product_id;
      const saved = await prisma.xianyuPublication.updateMany({
        where: { accountId, version, state: "creating" },
        data: { productId, state: "running" },
      });
      if (!saved.count) return "cancelled";
      phase = "read";
    }
    let detail = await sdk.detail(productId);
    if (
      !usernames.length ||
      !detail.publish_shop?.length ||
      detail.publish_shop.some((s) => !usernames.includes(s.user_name)) ||
      usernames.some(
        (n) => !detail.publish_shop?.some((s) => s.user_name === n),
      )
    )
      stateError("店铺范围不一致，请人工核对");
    if (expected && ![21, 22, 31, 36].includes(detail.product_status))
      stateError("远端状态不允许编辑或上架，请核对是否已售出或删除");
    if (
      expected &&
      (detail.stock !== 1 ||
        usernames.some(
          (name) =>
            !shops.some((shop) => shop.user_name === name && shop.is_valid),
        ))
    )
      stateError("库存不是单件或店铺授权无效，请先核对");
    const edit = async (id: string) => {
      const content = publicContent(input);
      if (!differs(detail, usernames, { ...content, price: detail.price }))
        return sdk.editPrice(id, content.price);
      return sdk.edit(id, input, usernames);
    };
    if (mode !== "check") {
      // The platform's timestamp has second precision. Compare content too.
      if ((expected || job.syncContent) && job.productId) {
        const mappings = await prisma.xianyuProductMapping.findMany({
          where: { accountId, productId },
        });
        for (const link of mappings) {
          const row = detail.publish_shop.find(
            (r) => String(r.item_id) === link.itemId,
          );
          if (!row) stateError("闲鱼商品编号已变化，请先核对");
          const known = link.remote as ReturnType<typeof remoteFields>;
          const current = remoteFields(detail, row);
          if (
            known.priceCents !== current.priceCents ||
            known.title !== current.title ||
            known.description.trim() !== current.description ||
            JSON.stringify(known.images) !== JSON.stringify(current.images) ||
            (expected && (known.status === 22) !== (current.status === 22))
          )
            stateError("闲鱼商品已变化，等待同步核对");
        }
      }
      if (
        expected &&
        job.remoteTime !== null &&
        BigInt(detail.update_time) !== job.remoteTime
      )
        stateError("闲鱼商品已变化，请重新导入并核对");
      if (!(await prisma.xianyuPublication.findFirst({ where: lock })))
        return "cancelled";
      if (!expected) {
        const before = detail;
        if (detail.product_status === 22) {
          phase = "write";
          await sdk.downShelf(productId);
          detail = await sdk.detail(productId);
          if (detail.product_status === 22)
            return finish("pending", "等待闲鱼下架确认");
        }
        if (
          job.syncContent &&
          [21, 31, 36].includes(detail.product_status) &&
          differs(detail, usernames, publicContent(input))
        ) {
          if (
            (job.remoteTime !== null &&
              BigInt(before.update_time) !== job.remoteTime) ||
            before.price !== detail.price ||
            before.title !== detail.title ||
            JSON.stringify(before.publish_shop) !==
              JSON.stringify(detail.publish_shop)
          )
            stateError("闲鱼商品已变化，请核对后再编辑");
          if (!(await prisma.xianyuPublication.findFirst({ where: lock })))
            return "cancelled";
          phase = "write";
          await edit(productId);
        }
      } else {
        if (differs(detail, usernames, expected)) {
          phase = "write";
          await edit(productId);
          if (detail.product_status !== 22) {
            detail = await sdk.detail(productId);
            if (differs(detail, usernames, expected))
              return finish("failed", "编辑尚未生效，请核对商品内容");
          }
        }
        if (detail.product_status !== 22) {
          if (![21, 31, 36].includes(detail.product_status))
            stateError("当前闲鱼状态不允许上架");
          if (!(await prisma.xianyuPublication.findFirst({ where: lock })))
            return "cancelled";
          phase = "write";
          await sdk.publish(productId, usernames);
        }
      }
      if (phase === "write") detail = await sdk.detail(productId);
    }
    const first = detail.publish_shop?.[0];
    if (
      expected
        ? detail.product_status !== 22 ||
          detail.stock !== 1 ||
          (detail.publish_status !== undefined &&
            detail.publish_status !== 3) ||
          differs(detail, usernames, expected) ||
          !detail.publish_shop?.every((s) => s.item_id && s.item_id !== "0")
        : ![-1, 21, 23, 31, 33, 36].includes(detail.product_status) ||
          (job.syncContent &&
            [21, 31, 36].includes(detail.product_status) &&
            differs(detail, usernames, publicContent(input)))
    ) {
      return finish("pending", "等待闲鱼确认，请稍后核对");
    }
    return await prisma.$transaction(async (tx) => {
      const changed = await tx.xianyuPublication.updateMany({
        where: lock,
        data: {
          state: "confirmed",
          remoteTime: BigInt(detail.update_time),
          message: null,
        },
      });
      if (!changed.count) return "cancelled";
      if (expected && first?.item_id) {
        for (const row of detail.publish_shop ?? []) {
          const shop = shops.find(
            (s) => s.user_name === row.user_name && s.is_valid,
          );
          if (!shop || !row.item_id || row.item_id === "0")
            throw new DomainError(
              "CONFLICT",
              "店铺或闲鱼商品编号无法核对",
              409,
            );
          const shopId = shop.authorize_id;
          const productId = detail.product_id;
          const key = { productId_shopId: { productId, shopId } };
          const linked = await tx.xianyuProductMapping.findUnique({
            where: key,
          });
          if (linked?.accountId && linked.accountId !== accountId)
            stateError("商品已关联其他账号");
          const info = {
            name: shop.shop_name || shop.user_name,
            username: shop.user_name,
            valid: shop.is_valid,
          };
          await tx.xianyuShop.upsert({
            where: { id: shopId },
            create: { id: shopId, ...info },
            update: info,
          });
          const remote = {
            title: expected.title,
            description: expected.content,
            priceCents: expected.price,
            images: expected.images,
            status: 22,
          };
          const data = {
            accountId,
            itemId: row.item_id,
            remote,
            snapshot: remote,
            state: "matched",
            remoteTime: BigInt(detail.update_time),
          };
          await tx.xianyuProductMapping.upsert({
            where: key,
            create: { shopId, productId, ...data },
            update: data,
          });
        }
        const updated = await tx.codmAccount.updateMany({
          where: {
            id: accountId,
            deletedAt: null,
            status: ACCOUNT_STATUS.unlisted,
            updatedAt: account.updatedAt,
          },
          data: {
            status: ACCOUNT_STATUS.listed,
            xianyuUrl: "https://www.goofish.com/item?id=" + first.item_id,
          },
        });
        if (!updated.count) stateError("本地账号已变化，请重新核对");
      } else {
        for (const row of detail.publish_shop ?? []) {
          const remote = remoteFields(detail, row);
          const previous = await tx.xianyuProductMapping.findFirst({
            where: {
              accountId,
              productId: detail.product_id,
              shop: { username: row.user_name },
            },
          });
          const snapshot = previous?.snapshot as ReturnType<
            typeof remoteFields
          > | null;
          await tx.xianyuProductMapping.updateMany({
            where: {
              accountId,
              productId: detail.product_id,
              shop: { username: row.user_name },
            },
            data: {
              state: "offline",
              remote,
              ...(job.syncContent
                ? { snapshot: remote }
                : snapshot
                  ? { snapshot: { ...snapshot, status: 31 } }
                  : {}),
              remoteTime: BigInt(detail.update_time),
            },
          });
        }
      }
      return "confirmed";
    });
  } catch (e) {
    const message =
      e instanceof DomainError || e instanceof XianyuError
        ? e.message
        : "同步失败，请检查内容、图片和网络";
    if (e instanceof XianyuError && e.rejected)
      return finish("failed", message);
    if (phase === "create")
      return finish("unknown", "创建结果未确认，禁止重复创建。" + message);
    if (e instanceof DomainError && e.code === "CONFLICT")
      return finish("conflict", message);
    return finish(
      phase === "write" || mode === "check" ? "pending" : "failed",
      message,
    );
  }
}
export async function listPublications() {
  const rows = await prisma.xianyuPublication.findMany({
    where: { state: { not: "cancelled" } },
    orderBy: { updatedAt: "desc" },
    take: 100,
    include: { account: { select: { serialNumber: true, deletedAt: true } } },
  });
  return rows.map((row) => ({
    id: Number(row.accountId),
    archived: !!row.account.deletedAt,
    version: row.version,
    stale: Date.now() - row.updatedAt.getTime() >= staleAfter,
    serial: row.account.serialNumber,
    productId: row.productId,
    state: row.state,
    target: row.target,
    message: row.message,
  }));
}
