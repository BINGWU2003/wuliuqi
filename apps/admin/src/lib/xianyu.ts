import {
  DomainError,
  listPublishTemplates,
  type RemoteListing,
  getAdminAccountById,
  processPublication,
  publicationEnabled,
  configuredXianyuClient,
} from "@wuliuqi/domain";
import type { AdminAccount } from "@wuliuqi/types";
import { type ProductDetail, profileFromDetail } from "@wuliuqi/xianyu";

export function client() {
  return configuredXianyuClient();
}

export async function finishAdminWrite(account: AdminAccount) {
  if (!publicationEnabled()) return account;
  try {
    const state = await processPublication(account.id);
    if (!state) return account;
    const fresh = await getAdminAccountById(account.id);
    return { ...(fresh ?? account), xianyuSync: state };
  } catch {
    // The local transaction already committed. Never prompt the user to create it twice.
    return { ...account, xianyuSync: "failed" };
  }
}

export async function catalog(page: number) {
  const sdk = client();
  const [shops, products, templates] = await Promise.all([
    sdk.shops(),
    sdk.products(page),
    listPublishTemplates(),
  ]);
  return {
    shops: shops.map((s) => ({
      id: s.authorize_id,
      name: s.shop_name || s.user_name,
      template: templates.find((t) => t.shopId === s.authorize_id)?.productId,
      valid: s.is_valid,
    })),
    ...products,
  };
}

export async function preview(productId: string) {
  const sdk = client();
  const [shops, product] = await Promise.all([
    sdk.shops(),
    sdk.detail(productId),
  ]);
  return {
    profile: profileFromDetail(product, shops),
    productId,
    updated: product.update_time,
    listings: (product.publish_shop ?? []).map((row) => {
      const matched = shops.filter((shop) => shop.user_name === row.user_name);
      const shop = matched.length === 1 ? matched[0] : undefined;
      return {
        shop: shop
          ? {
              id: shop.authorize_id,
              username: shop.user_name,
              name: shop.shop_name || shop.user_name,
              valid: shop.is_valid,
            }
          : null,
        itemId: row.item_id ? String(row.item_id) : null,
        ...content(product, row),
      };
    }),
  };
}
function content(
  product: ProductDetail,
  row: NonNullable<ProductDetail["publish_shop"]>[number],
) {
  return {
    title: row.title || product.title,
    description: (row.content ?? "").trim(),
    images: row.images ?? [],
    priceCents: product.price,
    status: product.product_status,
  };
}
export async function importPreview(
  productId: string,
  updated: number,
): Promise<RemoteListing[]> {
  const data = await preview(productId);
  if (data.updated !== updated)
    throw new DomainError("STALE_LISTING", "商品已更新，请重新查看详情", 409);
  if (!data.listings.length)
    throw new DomainError("EMPTY_LISTING", "暂无可关联的店铺商品");
  return data.listings.map(({ itemId, shop, ...rest }) => {
    if (!shop?.valid || !itemId || itemId === "0")
      throw new DomainError("MISSING_SHOP", "请核对店铺授权和闲鱼商品编号");
    return { productId, updated, itemId, shop, ...rest };
  });
}
