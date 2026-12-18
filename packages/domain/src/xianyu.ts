import { Prisma } from "@prisma/client";
import { adminAccountCreateSchema } from "@wuliuqi/validators";
import { createAdminAccount } from "./admin";
import { queuePublication, publicationEnabled } from "./publication";
import { configuredXianyuClient, remoteFields } from "./gateway";
import { isDeepStrictEqual } from "node:util";
import { prisma } from "@wuliuqi/db";
import { ACCOUNT_STATUS } from "@wuliuqi/types";
import { DomainError, listAttributeDefinitionsForGame } from "./admin";
import { extractCodmAttributes } from "./codm-import";
import { record as logEvent } from "./history";

export type RemoteListing = {
  productId: string;
  itemId: string;
  shop: { id: string; username: string; name: string; valid: boolean };
  updated: number;
  title: string;
  description: string;
  images: string[];
  priceCents: number;
  status: number;
};

export function itemIdFromLink(link: string | null) {
  if (!link) return null;
  try {
    const url = new URL(link);
    if (!["https:", "http:"].includes(url.protocol)) return null;
    const host = url.hostname;
    const isItem =
      (["goofish.com", "www.goofish.com", "m.goofish.com"].includes(host) &&
        url.pathname === "/item") ||
      (host === "2.taobao.com" && url.pathname === "/item.htm");
    const ids = url.searchParams.getAll("id");
    return isItem && ids.length === 1 && /^[1-9]\d{0,18}$/.test(ids[0]!)
      ? ids[0]!
      : null;
  } catch {
    return null;
  }
}

export function listingDifferences(
  remote: RemoteListing,
  account: {
    title: string;
    describe: string | null;
    images: unknown;
    price: unknown;
    status: number;
  },
) {
  const status =
    remote.status === 22
      ? ACCOUNT_STATUS.listed
      : remote.status === 33
        ? ACCOUNT_STATUS.sold
        : [21, 23, 31, 36].includes(remote.status)
          ? ACCOUNT_STATUS.unlisted
          : null;
  const changes: string[] = [];
  if (account.title !== remote.title) changes.push("标题");
  if (
    (account.describe ?? "") !== asRichText(remote.description) &&
    (account.describe ?? "") !== remote.description
  )
    changes.push("描述");
  if (JSON.stringify(account.images ?? []) !== JSON.stringify(remote.images))
    changes.push("图片");
  if (Math.round(Number(account.price) * 100) !== remote.priceCents)
    changes.push("售价");
  if (account.status !== status) changes.push("状态");
  return changes;
}

export function asRichText(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replace(/\r?\n/g, "<br>");
}

export async function stageListings(listings: RemoteListing[], actor?: number) {
  return prisma.$transaction(
    async (tx) => {
      if (listings.length > 1)
        throw new DomainError("MULTI_SHOP", "请先在闲鱼核对多店商品", 409);
      const result = [];
      for (const listing of listings) {
        const { shop, productId, itemId, updated, ...remote } = listing;
        const existing = await tx.xianyuProductMapping.findUnique({
          where: { productId_shopId: { productId, shopId: shop.id } },
        });
        if (
          existing &&
          (existing.itemId !== itemId || existing.remoteTime > BigInt(updated))
        )
          throw new DomainError(
            "STALE_LISTING",
            "商品已变化，请刷新后核对",
            409,
          );
        const byItem = await tx.xianyuProductMapping.findUnique({
          where: { itemId },
        });
        if (byItem && !existing)
          throw new DomainError(
            "ITEM_CONFLICT",
            "该闲鱼商品已关联其他管家商品",
            409,
          );
        if (existing?.accountId || existing?.state === "ignored") continue;
        if (!existing && remote.status !== 22) continue;
        if (await tx.xianyuPublication.findUnique({ where: { productId } }))
          continue;
        const state = [33, -1].includes(remote.status) ? "closed" : "pending";
        const data = { remote, remoteTime: BigInt(updated), state };
        if (
          existing &&
          existing.state === state &&
          existing.remoteTime === data.remoteTime &&
          isDeepStrictEqual(existing.remote, remote)
        )
          continue;
        await tx.xianyuShop.upsert({
          where: { id: shop.id },
          create: shop,
          update: shop,
        });
        await tx.xianyuProductMapping.upsert({
          where: { productId_shopId: { productId, shopId: shop.id } },
          create: { ...data, productId, shopId: shop.id, itemId },
          update: data,
        });
        if (actor)
          await logEvent(tx, actor, "同步待审核商品", undefined, {
            productId,
            itemId,
            state,
          });
        result.push({
          itemId,
          state,
          differences: [] as string[],
          serialNumber: undefined,
        });
      }
      return result;
    },
    { isolationLevel: "Serializable" },
  );
}

export async function stagedListings(
  page: number,
  ignored = false,
  shopId?: string,
) {
  const where = {
    accountId: null,
    state: ignored ? "ignored" : "pending",
    shopId,
  };
  const definitions = await listAttributeDefinitionsForGame(
    prisma,
    "codm",
    true,
  );
  const [rows, count, shops] = await prisma.$transaction([
    prisma.xianyuProductMapping.findMany({
      where,
      include: {
        shop: { select: { name: true } },
        account: { select: { id: true, serialNumber: true, deletedAt: true } },
      },
      orderBy: [{ updatedAt: "desc" }, { itemId: "asc" }],
      take: 20,
      skip: (page - 1) * 20,
    }),
    prisma.xianyuProductMapping.count({ where }),
    prisma.xianyuShop.findMany({ select: { id: true, name: true } }),
  ]);
  return {
    count,
    shops,
    definitions: definitions.map(({ attrKey, label, options }) => ({
      attrKey,
      label,
      options,
    })),
    list: rows.map((row) => ({
      attributes: extractCodmAttributes(listingText(row.remote), definitions),
      itemId: row.itemId,
      productId: row.productId,
      shop: row.shop.name,
      draft: row.reviewDraft,
      state: row.state,
      serialNumber: row.account?.serialNumber,
      accountId: row.account?.id.toString(),
      archived: !!row.account?.deletedAt,
      version: row.updatedAt.toISOString(),
      remote: row.remote as Pick<
        RemoteListing,
        "title" | "priceCents" | "images" | "description" | "status"
      >,
    })),
  };
}

function listingText(remote: unknown) {
  const { title, description } = remote as RemoteListing;
  return title + "\n" + description;
}

export async function stagedAttributeInput(itemId: string, version: string) {
  const record = await prisma.xianyuProductMapping.findUnique({
    where: { itemId },
  });
  if (
    !record ||
    record.state !== "pending" ||
    record.updatedAt.toISOString() !== version
  )
    throw new DomainError("STALE_LISTING", "记录已变化，请重新核对", 409);
  const definitions = await listAttributeDefinitionsForGame(
    prisma,
    "codm",
    true,
  );
  const text = listingText(record.remote);
  return { definitions, text };
}

export async function reviewListing(
  itemId: string,
  version: string,
  action: "ignore" | "restore" | "save" | "approve",
  actor: number,
  input?: unknown,
  sdk?: ReturnType<typeof configuredXianyuClient>,
) {
  const row = await prisma.xianyuProductMapping.findUnique({
    where: { itemId },
    include: { shop: true },
  });
  if (
    !row ||
    row.accountId ||
    row.updatedAt.toISOString() !== version ||
    row.state !== (action === "restore" ? "ignored" : "pending")
  )
    throw new DomainError("STALE_LISTING", "记录已变化，请刷新核对", 409);
  const where = {
    itemId,
    accountId: null,
    updatedAt: row.updatedAt,
    state: row.state,
  };
  const update = async (
    data: Prisma.XianyuProductMappingUpdateManyMutationInput,
  ) => {
    const changed = await prisma.xianyuProductMapping.updateMany({
      where,
      data,
    });
    if (!changed.count)
      throw new DomainError("STALE_LISTING", "记录已被更新，请刷新", 409);
    return { saved: true };
  };
  if (action === "ignore")
    return update({ state: "ignored", reviewDraft: Prisma.DbNull });
  if (action === "save")
    return update({ reviewDraft: input as Prisma.InputJsonValue });
  const product = await (sdk ?? configuredXianyuClient()).detail(row.productId);
  const listing = product.publish_shop?.[0];
  if (product.product_status === 33 || product.product_status === -1) {
    await update({ state: "closed" });
    await prisma.xianyuSyncLog.create({
      data: {
        direction: "in",
        source: "review",
        action: "移出待审核",
        result: "done",
        productId: row.productId,
        shopId: row.shopId,
        message: product.product_status === 33 ? "已售" : "已删除",
      },
    });
    throw new DomainError("CLOSED", "商品已售或已删除，已移出待审核", 409);
  }
  if (
    !listing ||
    product.publish_shop?.length !== 1 ||
    listing.user_name !== row.shop.username ||
    String(listing.item_id) !== itemId ||
    product.product_id !== row.productId ||
    BigInt(product.update_time) < row.remoteTime
  )
    throw new DomainError("CONFLICT", "请核对商品编号、店铺和版本", 409);
  const remote = remoteFields(product, listing);
  const fresh = {
    remote,
    remoteTime: BigInt(product.update_time),
    state: "pending",
  };
  if (action === "restore") return update(fresh);
  if (!publicationEnabled())
    throw new DomainError("DISABLED", "请先开启闲鱼写入", 409);
  const form = adminAccountCreateSchema.parse(input);
  if (
    !isDeepStrictEqual(remote, row.remote) ||
    fresh.remoteTime !== row.remoteTime
  ) {
    const changed = Object.keys(remote).filter(
      (k) =>
        !isDeepStrictEqual(
          (row.remote as Record<string, unknown>)[k],
          remote[k as keyof typeof remote],
        ),
    );
    await update({ ...fresh, reviewDraft: form as Prisma.InputJsonValue });
    throw new DomainError(
      "STALE_LISTING",
      "闲鱼商品已更新（" +
        (changed.join("、") || "版本") +
        "），已暂存你的填写，请刷新对照后提交",
      409,
    );
  }
  if (
    product.stock !== 1 ||
    ![22, 31, 36].includes(remote.status) ||
    (form.status === 1 && remote.status !== 22)
  )
    throw new DomainError(
      "OFFLINE",
      "请核对库存和闲鱼状态，已下架商品仅可保存为下架",
      409,
    );
  return prisma.$transaction(
    async (tx) => {
      if (
        await tx.xianyuPublication.findUnique({
          where: { productId: row.productId },
        })
      )
        throw new DomainError("BOUND", "商品已有发布任务", 409);
      const created = await createAdminAccount(
        {
          ...form,
          publishShopId: undefined,
          xianyuUrl: "https://www.goofish.com/item?id=" + itemId,
        },
        tx,
      );
      const account = await tx.codmAccount.update({
        where: { id: created.id },
        data: { publishShopId: row.shopId },
      });
      const bound = await tx.xianyuProductMapping.updateMany({
        where,
        data: {
          accountId: account.id,
          state: "matched",
          snapshot: remote,
          reviewDraft: Prisma.DbNull,
        },
      });
      if (!bound.count)
        throw new DomainError("STALE_LISTING", "已被其他人审核", 409);
      await queuePublication(tx, account, "save");
      await logEvent(tx, actor, "审核入库", created.id, {
        itemId,
        productId: row.productId,
      });
      return created;
    },
    { isolationLevel: "Serializable" },
  );
}
