import { expect, it, vi } from "vitest";
import {
  createXianyuClient,
  publicContent,
  createPayload,
  publicationProfile,
} from "./index";
const input = {
  title: "测试账号",
  description: "<p>第一行</p><p>第二行&amp;内容</p>",
  images: ["https://example.com/1.jpg"],
  price: 123.45,
  costPrice: 70,
  email: "private@example.com",
};
const profile = publicationProfile.parse({
  item_biz_type: 1,
  sp_biz_type: 2,
  channel_cat_id: "test",
  shops: [{ authorize_id: "4", province: 1, city: 2, district: 3 }],
});
it("输出带换行的纯文本，通过白名单构建发布参数", () => {
  const shops = [{ authorize_id: "4", user_name: "seller", is_valid: true }];
  const payload = createPayload(input, profile, shops);
  expect(payload).toMatchObject({
    stock: 1,
    price: 12345,
    publish_shop: [
      {
        user_name: "seller",
        title: "测试账号",
        content: "第一行\n第二行&内容",
      },
    ],
  });
  expect(JSON.stringify(payload)).not.toContain("private");
  expect(JSON.stringify(payload)).not.toContain("costPrice");
  expect(() => createPayload(input, profile, [])).toThrow();
  expect(() => publicContent({ ...input, title: "中".repeat(31) })).toThrow();
  expect(() =>
    publicContent({ ...input, images: Array(10).fill(input.images[0]) }),
  ).toThrow();
  expect(() => publicContent({ ...input, price: 0 })).toThrow();
});
it("上架和下架使用精确的整数 ID，业务拒绝与网络结果不明分开处理", async () => {
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ code: 0 }))
    .mockResolvedValueOnce(Response.json({ code: 11 }));
  const sdk = createXianyuClient("a", "b", send);
  await sdk.publish("9007199254740993", ["seller"]);
  await expect(sdk.downShelf("9007199254740993")).rejects.toMatchObject({
    rejected: true,
  });
  expect(send.mock.calls[0]?.[1]?.body).toBe(
    '{"product_id":9007199254740993,"user_name":["seller"]}',
  );
  expect(send.mock.calls[1]?.[1]?.body).toBe('{"product_id":9007199254740993}');
});
it("单独改价不改写标题、描述、图片或店铺", async () => {
  const send = vi.fn<typeof fetch>(async () =>
    Response.json({
      code: 0,
      data: { product_id: "9007199254740993", product_status: 22 },
    }),
  );
  const sdk = createXianyuClient("a", "b", send);
  await sdk.editPrice("9007199254740993", 10000);
  expect(send.mock.calls[0]?.[1]?.body).toBe(
    '{"product_id":9007199254740993,"price":10000}',
  );
  await expect(sdk.editPrice("1", 0)).rejects.toThrow();
  expect(send).toHaveBeenCalledTimes(1);
});
it("仅升级支持 HTTPS 的阿里图片域名", async () => {
  const sdk = createXianyuClient("a", "b", async () =>
    Response.json({
      code: 0,
      data: {
        product_id: "1",
        title: "CODM",
        stock: 1,
        price: 1,
        update_time: 1,
        product_status: 22,
        publish_shop: [
          {
            user_name: "s",
            images: [
              "http://img.alicdn.com/a",
              "http://img.alicdn.com.example.org/a",
            ],
          },
        ],
      },
    }),
  );
  expect((await sdk.detail("1")).publish_shop?.[0]?.images).toEqual([
    "https://img.alicdn.com/a",
    "http://img.alicdn.com.example.org/a",
  ]);
});
