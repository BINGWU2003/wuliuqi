import { prisma } from "@wuliuqi/db";
import { ACCOUNT_STATUS } from "@wuliuqi/types";
import type { AccountAttributes } from "@wuliuqi/types";
import {
  DomainError,
  nextCodmSerial,
  listAttributeDefinitionsForGame,
  normalizeAccountAttributesForWrite,
} from "./admin";
import { extractCodmAttributes } from "./codm-import";
import { record as logEvent, snapshot } from "./history";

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
      : [23, 33].includes(remote.status)
        ? ACCOUNT_STATUS.sold
        : [21, 31, 36].includes(remote.status)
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
        const candidates = await tx.codmAccount.findMany({
          where: {
            OR: [
              { xianyuUrl: { contains: itemId } },
              ...(existing?.accountId ? [{ id: existing.accountId }] : []),
            ],
          },
          select: {
            id: true,
            serialNumber: true,
            xianyuUrl: true,
            title: true,
            describe: true,
            images: true,
            price: true,
            status: true,
          },
        });
        const matches = candidates.filter(
          (row) => itemIdFromLink(row.xianyuUrl) === itemId,
        );
        const account = existing?.accountId
          ? candidates.find((row) => row.id === existing.accountId)
          : matches.length === 1
            ? matches[0]
            : undefined;
        const differences = account ? listingDifferences(listing, account) : [];
        if (matches.length > 1 || matches.some((row) => row.id !== account?.id))
          differences.push("重复链接");
        if (account && itemIdFromLink(account.xianyuUrl) !== itemId) {
          const primary = itemIdFromLink(account.xianyuUrl);
          const sibling =
            primary &&
            (await tx.xianyuProductMapping.findFirst({
              where: { productId, accountId: account.id, itemId: primary },
            }));
          if (!sibling) differences.push("商品链接");
        }
        // A newly imported draft stays offline until its owner finishes it.
        const draft =
          existing?.state === "draft" &&
          account?.status === ACCOUNT_STATUS.unlisted &&
          differences.every((field) => field === "状态") &&
          listing.status === 22;
        const state = draft
          ? "draft"
          : differences.length
            ? "conflict"
            : account
              ? "matched"
              : "pending";
        const data = {
          remote,
          remoteTime: BigInt(updated),
          state,
          accountId: account?.id,
          ...(state === "matched" ? { snapshot: remote } : {}),
        };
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
        if (account && existing?.accountId !== account.id)
          await logEvent(tx, actor, "按闲鱼编号关联", Number(account.id), {
            productId,
            itemId,
            state,
          });
        result.push({
          itemId,
          state,
          differences,
          serialNumber: account?.serialNumber,
        });
      }
      return result;
    },
    { isolationLevel: "Serializable" },
  );
}

export async function stagedListings(page: number) {
  const definitions = await listAttributeDefinitionsForGame(
    prisma,
    "codm",
    true,
  );
  const [rows, count] = await prisma.$transaction([
    prisma.xianyuProductMapping.findMany({
      include: {
        shop: { select: { name: true } },
        account: { select: { id: true, serialNumber: true, deletedAt: true } },
      },
      orderBy: [{ updatedAt: "desc" }, { itemId: "asc" }],
      take: 20,
      skip: (page - 1) * 20,
    }),
    prisma.xianyuProductMapping.count(),
  ]);
  return {
    count,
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

export async function createStagedDraft(
  itemId: string,
  version: string,
  suggestions: AccountAttributes = {},
  actor?: number,
) {
  return prisma.$transaction(
    async (tx) => {
      const record = await tx.xianyuProductMapping.findUnique({
        where: { itemId },
      });
      if (
        !record ||
        record.accountId ||
        record.state !== "pending" ||
        record.updatedAt.toISOString() !== version
      )
        throw new DomainError("STALE_LISTING", "记录已变化，请重新核对", 409);
      const linked = await tx.xianyuProductMapping.findFirst({
        where: { productId: record.productId, accountId: { not: null } },
      });
      if (linked)
        throw new DomainError(
          "EXISTING_ACCOUNT",
          "同一管家商品已有关联账号，请核对其他店铺的记录",
          409,
        );
      const links = await tx.codmAccount.findMany({
        where: { xianyuUrl: { contains: itemId } },
        select: { xianyuUrl: true },
      });
      if (links.some((row) => itemIdFromLink(row.xianyuUrl) === itemId))
        throw new DomainError(
          "EXISTING_ACCOUNT",
          "发现已有账号，请重新导入关联",
          409,
        );
      const remote = record.remote as Pick<
        RemoteListing,
        "title" | "priceCents" | "images" | "description" | "status"
      >;
      if (
        ![21, 22, 31, 36].includes(remote.status) ||
        !remote.title.trim() ||
        remote.title.length > 255 ||
        remote.title.includes("<") ||
        remote.priceCents > 9999999999 ||
        remote.images.some(
          (image) =>
            !/^https:\/\/[\w.-]+\//i.test(image) || image.includes("<"),
        )
      )
        throw new DomainError(
          "INVALID_DRAFT",
          "商品状态或内容不适合创建草稿，请人工核对",
        );
      const definitions = await listAttributeDefinitionsForGame(
        tx,
        "codm",
        true,
      );
      const attributes = normalizeAccountAttributesForWrite(
        {
          ...suggestions,
          ...extractCodmAttributes(listingText(remote), definitions),
        },
        definitions,
      );
      const account = await tx.codmAccount.create({
        data: {
          attributes,
          serialNumber: await nextCodmSerial(tx),
          title: remote.title,
          describe: asRichText(remote.description),
          images: remote.images,
          price: (remote.priceCents / 100).toFixed(2),
          status: ACCOUNT_STATUS.unlisted,
          xianyuUrl: "https://www.goofish.com/item?id=" + itemId,
        },
      });
      await logEvent(tx, actor, "导入商品草稿", Number(account.id), {
        productId: record.productId,
        after: snapshot(account),
      });
      await tx.xianyuProductMapping.update({
        where: { itemId },
        data: { accountId: account.id, state: "draft" },
      });
      return {
        accountId: account.id.toString(),
        serialNumber: account.serialNumber,
      };
    },
    { isolationLevel: "Serializable" },
  );
}
