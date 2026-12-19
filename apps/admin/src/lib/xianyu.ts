import { shopActive } from "@wuliuqi/domain";
import { configuredXianyuClient } from "@wuliuqi/domain";
import { profileFromDetail, type ProductDetail } from "@wuliuqi/xianyu";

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

export async function preview(productId: string) {
  const sdk = configuredXianyuClient();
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
              valid: shopActive(shop),
            }
          : null,
        itemId: row.item_id ? String(row.item_id) : null,
        ...content(product, row),
      };
    }),
  };
}
