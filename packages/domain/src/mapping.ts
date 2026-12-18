import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@wuliuqi/db";
import { publicContent } from "@wuliuqi/xianyu";
import { DomainError, assertAccountEmailForWrite } from "./admin";
import { asRichText, itemIdFromLink } from "./xianyu";
import { configuredXianyuClient, remoteFields } from "./gateway";
import { publicationEnabled, queuePublication } from "./publication";
import { snapshot, record, serializable } from "./history";
import type { Gateway } from "./reconcile";

function stop(msg: string): never {
  throw new DomainError("MAPPING", msg, 409);
}
const digest = (v: unknown) =>
  createHash("sha256")
    .update(
      JSON.stringify(v, (_, x) => (typeof x === "bigint" ? String(x) : x)),
    )
    .digest("hex");
const clean = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\d]/gu, "");
function grams(title: string) {
  const s = Array.from(clean(title));
  return new Set(s.length < 2 ? s : s.slice(1).map((ch, i) => s[i] + ch));
}
export function titleScore(a: string, b: string) {
  const x = grams(a),
    y = grams(b);
  return Math.round(
    (200 * [...x].filter((g) => y.has(g)).length) /
      Math.max(1, x.size + y.size),
  );
}
async function live(productId: string, sdk: Gateway) {
  const d = await sdk.detail(productId);
  const shops = await sdk.shops();
  const rows = (d.publish_shop ?? [])
    .map((row) => {
      const matching = shops.filter((s) => s.user_name === row.user_name);
      const shop = matching[0];
      if (
        !shop ||
        matching.length !== 1 ||
        !row.item_id ||
        String(row.item_id) === "0"
      )
        stop("缺少店铺授权或刊登编号，请先在闲鱼核对");
      return {
        shop: {
          id: shop.authorize_id,
          name: shop.shop_name || shop.user_name,
          username: shop.user_name,
          valid: shop.is_valid,
        },
        itemId: String(row.item_id),
        remote: remoteFields(d, row),
      };
    })
    .sort((a, b) => a.shop.id.localeCompare(b.shop.id));
  if (
    !rows.length ||
    new Set(rows.map((r) => r.itemId)).size !== rows.length ||
    new Set(rows.map((r) => r.shop.id)).size !== rows.length
  )
    stop("店铺或刊登编号缺失、重复");
  return {
    productId,
    rows,
    updated: d.update_time,
    status: d.product_status,
    stock: d.stock,
    publishStatus: d.publish_status ?? null,
  };
}
const relations = { publication: true, xianyuMappings: true } as const;
async function context(
  tx: Prisma.TransactionClient,
  d: Awaited<ReturnType<typeof live>>,
) {
  const links = await tx.xianyuProductMapping.findMany({
    where: { productId: d.productId },
    orderBy: { shopId: "asc" },
  });
  if (!links.length || links.some((l) => l.remoteTime > BigInt(d.updated)))
    stop("导入记录缺失或版本落后，请先重新导入");
  const pub = await tx.xianyuPublication.findUnique({
    where: { productId: d.productId },
  });
  const ids = [
    ...new Set(
      [...links.map((l) => l.accountId), pub?.accountId].filter(
        (v): v is bigint => !!v,
      ),
    ),
  ];
  const accounts = await tx.codmAccount.findMany({
    where: { id: { in: ids } },
    include: relations,
    orderBy: { id: "asc" },
  });
  const owners = accounts.map((a) => ({
    id: Number(a.id),
    serial: a.serialNumber,
    ...snapshot(a),
    archived: !!a.deletedAt,
  }));
  const version = digest([
    d,
    links.map((l) => [l.itemId, l.accountId, l.updatedAt, l.state]),
    accounts.map((a) => [
      a.id,
      a.updatedAt,
      a.publication?.version,
      a.publication?.state,
    ]),
  ]);
  return { accounts, owners, links, version };
}
export async function mappingReview(
  productId: string,
  query = "",
  sdk: Gateway = configuredXianyuClient(),
) {
  const d = await live(productId, sdk);
  const { owners, links, version } = await context(prisma, d);
  const first = d.rows[0]!.remote;
  const terms = [...grams(first.title)].slice(0, 18);
  const where: Prisma.CodmAccountWhereInput = {
    deletedAt: null,
    status: { not: 3 },
    OR: query
      ? [
          { serialNumber: { contains: query, mode: "insensitive" } },
          { title: { contains: query, mode: "insensitive" } },
          ...(/^[1-9]\d{0,14}$/.test(query) ? [{ id: BigInt(query) }] : []),
        ]
      : [
          { price: first.priceCents / 100 },
          { title: first.title },
          ...terms.map((term) => ({
            title: { contains: term, mode: "insensitive" as const },
          })),
        ],
  };
  const rows = await prisma.codmAccount.findMany({
    where,
    orderBy: { updatedAt: "desc" },
    take: 200,
    include: relations,
  });
  const candidates = rows
    .map((a) => ({
      id: Number(a.id),
      serial: a.serialNumber,
      ...snapshot(a),
      score: titleScore(a.title, first.title),
      occupied:
        a.xianyuMappings.some((l) => l.productId !== productId) ||
        (!!a.publication?.productId && a.publication.productId !== productId),
    }))
    .sort(
      (a, b) =>
        Number(b.serial === query || String(b.id) === query) -
          Number(a.serial === query || String(a.id) === query) ||
        b.score - a.score ||
        Math.abs(a.price - first.priceCents / 100) -
          Math.abs(b.price - first.priceCents / 100),
    )
    .slice(0, 10);
  return {
    ...d,
    owners,
    version,
    candidates,
    previous: links.map((l) => l.itemId),
  };
}
type Choice = { productId: string; version: string } & (
  | { action: "unbind" }
  | { action: "bind"; accountId: number; accountVersion: string }
  | { action: "align"; source: string }
);
export async function changeMapping(
  actor: number,
  input: Choice,
  sdk: Gateway = configuredXianyuClient(),
) {
  const { productId } = input;
  const d = await live(productId, sdk);
  return prisma.$transaction(async (tx) => {
    const { links, accounts, version } = await context(tx, d);
    if (version !== input.version) stop("商品或店铺已变化，请重新核对");
    if (
      d.rows.some((r) => !r.shop.valid) ||
      ![21, 22, 31, 36].includes(d.status) ||
      d.stock !== 1 ||
      (d.status === 22 && d.publishStatus !== null && d.publishStatus !== 3)
    )
      stop("请核对授权、库存和发布状态");
    const dest =
      input.action === "bind"
        ? await tx.codmAccount.findUnique({
            where: { id: input.accountId },
            include: relations,
          })
        : input.action === "align"
          ? accounts[0]
          : null;
    if (
      input.action === "bind" &&
      dest?.updatedAt.toISOString() !== input.accountVersion
    )
      stop("目标账号已变化");
    if (
      input.action === "align" &&
      (accounts.length !== 1 || !dest || !publicationEnabled())
    )
      stop("需有唯一关联账号且已开启写入");
    if (input.action === "unbind" && !accounts.length) stop("当前未关联");
    const oldItems = links.map((l) => l.itemId);
    const items = d.rows.map((r) => r.itemId);
    const allowed = new Set([...oldItems, ...items]);
    for (const a of [...accounts, ...(dest ? [dest] : [])]) {
      if (
        a.deletedAt ||
        a.status === 3 ||
        a.xianyuMappings.some((l) => l.productId !== productId) ||
        (a.publication?.productId && a.publication.productId !== productId)
      )
        stop("账号已归档、售出或已绑定其他商品");
      if (
        a.publication &&
        !["confirmed", "cancelled", "conflict"].includes(a.publication.state)
      )
        stop("先在发布记录中核对未完成任务");
      if (a.xianyuUrl && !allowed.has(itemIdFromLink(a.xianyuUrl) ?? ""))
        stop("存在其他商品链接，请先核对");
      if (a.id !== dest?.id && (a.status === 1 || d.status === 22))
        stop("解除或改绑前请先在两端下架");
    }
    if (dest) {
      const candidates = await tx.codmAccount.findMany({
        where: { OR: items.map((id) => ({ xianyuUrl: { contains: id } })) },
        select: { id: true, xianyuUrl: true },
      });
      if (
        candidates.some(
          (a) =>
            a.id !== dest.id &&
            !accounts.some((o) => o.id === a.id) &&
            allowed.has(itemIdFromLink(a.xianyuUrl) ?? ""),
        )
      )
        stop("商品链接被其他账号占用");
    }
    if (
      await tx.xianyuProductMapping.findFirst({
        where: { itemId: { in: items }, productId: { not: productId } },
      })
    )
      stop("刊登编号被其他管家商品占用");
    const meta = {
      productId,
      oldItems,
      items,
      from: accounts.map((a) => Number(a.id)),
      to: dest ? Number(dest.id) : null,
    };
    for (const a of accounts) {
      if (a.id !== dest?.id) {
        await tx.codmAccount.update({
          where: { id: a.id },
          data: { xianyuUrl: null, publishShopIds: [] },
        });
        await record(tx, actor, "解除闲鱼关联", Number(a.id), meta);
      }
    }
    await tx.xianyuTask.updateMany({
      where: {
        productId,
        source: "mapping",
        state: { in: ["queued", "failed"] },
      },
      data: { state: "done", message: "已由新的关联操作替代" },
    });
    await tx.xianyuPublication.deleteMany({
      where: {
        accountId: {
          in: [...accounts.map((a) => a.id), ...(dest ? [dest.id] : [])],
        },
      },
    });
    await tx.xianyuConflict.deleteMany({ where: { productId } });
    await tx.xianyuProductMapping.deleteMany({ where: { productId } });
    await tx.xianyuAlert.deleteMany({
      where: { key: { startsWith: "mapping/" + productId + "/" } },
    });
    const same =
      dest &&
      d.rows.every(({ remote: r }) => {
        const s = snapshot(dest);
        return (
          r.title === s.title &&
          r.description === s.description &&
          r.priceCents === Math.round(s.price * 100) &&
          JSON.stringify(r.images) === JSON.stringify(s.images) &&
          (r.status === 22) === (s.status === 1)
        );
      });
    for (const { shop, itemId, remote } of d.rows) {
      await tx.xianyuShop.upsert({
        where: { id: shop.id },
        create: shop,
        update: shop,
      });
      await tx.xianyuProductMapping.create({
        data: {
          productId,
          shopId: shop.id,
          itemId,
          accountId: dest?.id,
          remote,
          remoteTime: BigInt(d.updated),
          state: !dest
            ? "pending"
            : same || input.action === "align"
              ? "matched"
              : "conflict",
          ...(same ? { snapshot: remote } : {}),
        },
      });
    }
    if (!dest) return { message: "已解除全部店铺关联" };
    const id = Number(dest.id);
    const data = {
      xianyuUrl: "https://www.goofish.com/item?id=" + items[0],
      publishShopIds: d.rows.map((r) => r.shop.id),
    };
    if (input.action === "align") {
      const selected = d.rows.find((r) => r.shop.id === input.source)?.remote;
      if (input.source !== "local" && !selected) stop("来源店铺不存在");
      const s = snapshot(dest);
      const fields = selected
        ? {
            title: selected.title,
            description: asRichText(selected.description),
            images: selected.images,
            price: selected.priceCents / 100,
          }
        : {
            title: s.title,
            description: dest.describe ?? "",
            images: s.images,
            price: s.price,
          };
      if (fields.images.some((v) => !/^https:\/\//i.test(v)))
        stop("请核对图片地址");
      try {
        publicContent(fields);
      } catch {
        stop("内容不符合发布规则，请检查标题、描述、售价及图片");
      }
      if (d.status === 22) await assertAccountEmailForWrite(tx, dest.email, id);
      const saved = await tx.codmAccount.update({
        where: { id },
        data: {
          ...data,
          title: fields.title,
          describe: fields.description,
          images: fields.images,
          price: fields.price,
          status: d.status === 22 ? 1 : 2,
        },
      });
      await queuePublication(tx, saved, "save");
      await record(tx, actor, "统一多店铺内容", id, {
        ...meta,
        source: input.source,
        before: snapshot(dest),
        after: snapshot(
          await tx.codmAccount.findUniqueOrThrow({ where: { id } }),
        ),
      });
      return { message: "已提交统一内容，请核对发布记录", publish: id };
    }
    await tx.codmAccount.update({ where: { id }, data });
    await record(tx, actor, "关联闲鱼商品", id, meta);
    if (!same)
      await tx.xianyuTask.create({ data: { productId, source: "mapping" } });
    return {
      message: same
        ? "已关联全部店铺"
        : "已关联，内容差异待同步核对，请查看同步中心或选择统一来源",
    };
  }, serializable);
}
