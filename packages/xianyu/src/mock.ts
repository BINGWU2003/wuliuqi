import type { ProductDetail } from "./index";
import type { PublicationProfile } from "./publication";

const shops = ["A", "B"].map((name, i) => ({
  authorize_id: String(8001 + i),
  user_name: "mock_" + name,
  shop_name: "模拟店铺 " + name,
  is_valid: true,
  authorize_expires: 4102444800,
  item_biz_types: "2",
}));
export const mockProfile: PublicationProfile = {
  item_biz_type: 2,
  sp_biz_type: 2,
  channel_cat_id: "mock-codm",
  express_fee: 0,
  shops: shops.map(({ authorize_id }) => ({
    authorize_id,
    province: 110000,
    city: 110100,
    district: 110101,
  })),
};

type Product = ProductDetail & { source: number };
type Listing = NonNullable<ProductDetail["publish_shop"]>[number];
const now = () => Math.floor(Date.now() / 1000);
export function mockTransport(): typeof fetch {
  const products = new Map<string, Product>();
  const ok = (data: unknown) => Response.json({ code: 0, data });
  const title = "CODM 模拟商品 · 15 把神话";
  const { shops: areas, ...category } = mockProfile;
  products.set("10001", {
    ...category,
    product_id: "10001",
    title,
    price: 10000,
    stock: 1,
    source: 12,
    spec_type: 1,
    update_time: now(),
    product_status: 22,
    publish_status: 3,
    publish_shop: [
      {
        ...areas[0],
        item_id: "90001",
        status: 1,
        user_name: shops[0]!.user_name,
        title,
        content: "32 把传说，段位钻石，仅用于本机测试。",
        images: ["https://example.invalid/mock.png"],
      },
    ],
  });
  // All requests stay inside the mock. Unsupported endpoints never fall back to fetch.
  return async (url, init) => {
    const path = new URL(url instanceof Request ? url.url : url).pathname;
    const body = JSON.parse(await new Response(init?.body).text());
    if (path.endsWith("/user/authorize/list")) return ok({ list: shops });
    if (path.endsWith("/product/category/list"))
      return ok({
        list: [
          {
            sp_biz_type: 2,
            sp_biz_name: "模拟行业",
            channel_cat_id: "mock-codm",
            channel_cat_name: "模拟类目",
          },
        ],
      });
    if (path.endsWith("/product/pv/list")) return ok({ list: [] });
    if (path.endsWith("/product/list")) {
      const filtered = [...products.values()].filter(
        (p) =>
          !body.update_time ||
          (p.update_time >= body.update_time[0] &&
            p.update_time <= body.update_time[1]),
      );
      const start = (body.page_no - 1) * body.page_size;
      return ok({
        count: filtered.length,
        list: filtered.reverse().slice(start, start + body.page_size),
      });
    }
    if (path.endsWith("/product/create")) {
      const product_id = String(Date.now());
      const product: Product = {
        ...body,
        product_id,
        title: body.publish_shop[0].title,
        source: 91,
        spec_type: 1,
        update_time: now(),
        product_status: 21,
        publish_status: 2,
      };
      products.set(product_id, product);
      return ok(product);
    }
    const product = products.get(String(body.product_id));
    if (!product) return Response.json({ code: 404 });
    if (path.endsWith("/product/detail")) return ok(product);
    if (path === "/simulate") {
      if (body.price !== undefined) product.price = body.price;
      if (body.title) {
        product.title = body.title;
        for (const row of product.publish_shop ?? []) row.title = body.title;
      }
      if (body.status) product.product_status = body.status;
      product.publish_status = product.product_status === 22 ? 3 : 4;
    } else if (path.endsWith("/product/edit")) {
      const { publish_shop, ...patch } = body;
      Object.assign(product, patch, { product_id: String(body.product_id) });
      if (publish_shop) {
        product.title = body.publish_shop[0].title ?? product.title;
        product.publish_shop = product.publish_shop?.map((row) => ({
          ...row,
          ...body.publish_shop.find(
            (s: Listing) => s.user_name === row.user_name,
          ),
        }));
      }
    } else if (path.endsWith("/product/edit/stock")) {
      product.stock = body.stock;
    } else if (path.endsWith("/product/delete")) {
      product.product_status = -1;
    } else if (path.endsWith("/product/publish")) {
      if (body.specify_publish_time) {
        product.specify_publish_time = body.specify_publish_time;
        return ok(product);
      }
      product.product_status = 22;
      product.publish_status = 3;
      product.publish_shop = product.publish_shop?.map((row, i) => ({
        ...row,
        status: body.user_name.includes(row.user_name) ? 1 : 2,
        item_id: row.item_id || product.product_id + String(i + 1),
      }));
    } else if (path.endsWith("/product/downShelf")) {
      product.product_status = 31;
      product.publish_status = 4;
    } else return Response.json({ code: 405 });
    product.update_time = Math.max(now(), product.update_time + 1);
    return ok(product);
  };
}
