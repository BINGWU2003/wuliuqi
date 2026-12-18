import type { Prisma } from "@prisma/client";
import { prisma } from "@wuliuqi/db";
import {
  configuredXianyuClient as client,
  XianyuError,
  type ProductDetail,
} from "@wuliuqi/xianyu";

// Reserve a shared slot across Vercel instances, including interactive calls.
async function reserve(path: string, db: Prisma.TransactionClient) {
  const [slot] = await db.$queryRaw<{ delay: bigint }[]>`
INSERT INTO xianyu_quota AS q ("key","count") VALUES ('next',ceil(extract(epoch from clock_timestamp())*1000)::bigint)
ON CONFLICT ("key") DO UPDATE SET "count"=greatest(q."count"+110,excluded."count")
WHERE q."count"<excluded."count"+2500
RETURNING "count"-floor(extract(epoch from clock_timestamp())*1000)::bigint AS delay`;
  if (!slot) throw new XianyuError("闲鱼请求繁忙，请稍后再试", 429);
  const day = Math.floor(
    (Date.now() + Number(slot.delay) + 28800000) / 86400000,
  );
  const key = day + "/" + path;
  const quota = await db.xianyuQuota.upsert({
    where: { key },
    create: { key, count: 1 },
    update: { count: { increment: 1 } },
  });
  if (quota.count > 100000n)
    throw new XianyuError("闲鱼接口今日配额已用完", 429);
  if (slot.delay > 0)
    await new Promise((resolve) => setTimeout(resolve, Number(slot.delay)));
}
export const configuredXianyuClient = (db: Prisma.TransactionClient = prisma) =>
  client((path) => reserve(path, db));
export function remoteFields(
  d: ProductDetail,
  row: NonNullable<ProductDetail["publish_shop"]>[number],
) {
  return {
    title: row.title || d.title,
    description: (row.content ?? "").trim(),
    images: row.images ?? [],
    priceCents: d.price,
    status: d.product_status,
  };
}
