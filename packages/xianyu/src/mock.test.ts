import { afterEach, expect, it, vi } from "vitest";
import {
  XianyuError,
  createXianyuClient,
  sign,
  verifyNotification,
  configuredXianyuClient,
  profileFromDetail,
} from "./index";

import { mockTransport, mockProfile } from "./mock";
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("两家模拟店铺完整走 SDK，不调用网络或使用真实凭证", async () => {
  const network = vi.fn(() => {
    throw Error("不允许网络请求");
  });
  vi.stubGlobal("fetch", network);
  vi.stubEnv("APP_KEY", "mock");
  vi.stubEnv("APP_SECRET", "mock");
  const send = mockTransport();
  const client = createXianyuClient("mock", "mock", send);
  async function simulateAppEdit(input: {
    productId: string;
    title?: string;
    price?: number;
    status?: number;
  }) {
    const response = await send("https://mock.invalid/simulate", {
      body: JSON.stringify({ ...input, product_id: input.productId }),
    });
    const { code, data } = await response.json();
    if (code !== 0) throw new XianyuError("本机模拟店铺中找不到商品", 404);
    const body = JSON.stringify({
      product_id: input.productId,
      modify_time: data.update_time,
    });
    const timestamp = String(Math.floor(Date.now() / 1000));
    return verifyNotification(
      new URLSearchParams({
        appid: "mock",
        timestamp,
        sign: sign("mock", "mock", timestamp, body),
      }),
      body,
    );
  }
  const shops = await client.shops();
  expect(shops).toHaveLength(2);
  const sample = await client.detail("10001");
  expect(profileFromDetail(sample, shops)?.shops).toEqual(
    mockProfile.shops.slice(0, 1),
  );
  expect(profileFromDetail(sample, [...shops, ...shops])).toBeNull();
  expect(profileFromDetail(sample, [])).toBeNull();
  const input = {
    title: "测试商品",
    price: 55.11,
    description: "测试商品描述",
    images: ["https://example.invalid/image.jpg"],
  };
  const result = await client.create(input, mockProfile);
  const id = result.product_id;
  const names = shops.map((s) => s.user_name);
  expect((await client.detail(id)).product_status).toBe(21);
  await client.publish(id, names);
  const otherRequest = createXianyuClient("mock", "mock", send);
  expect(
    (await otherRequest.detail(id)).publish_shop?.map((s) => s.item_id),
  ).toEqual([id + "1", id + "2"]);
  await otherRequest.edit(id, { ...input, price: 100.01 }, names);
  expect((await client.detail(id)).price).toBe(10001);
  const before = await client.detail(id);
  await client.editPrice(id, 9900);
  expect(await client.detail(id)).toMatchObject({
    price: 9900,
    publish_shop: before.publish_shop,
  });
  await client.downShelf(id);
  expect((await client.detail(id)).product_status).toBe(31);
  expect(
    await simulateAppEdit({
      productId: id,
      title: "App 改标题",
      price: 24000,
      status: 22,
    }),
  ).toMatchObject({ productId: id, source: "push" });
  const edited = await client.detail(id);
  expect(edited).toMatchObject({
    title: "App 改标题",
    price: 24000,
    product_status: 22,
  });
  expect(
    (
      await client.products(1, 100, [edited.update_time, edited.update_time])
    ).list.some((p) => p.product_id === id),
  ).toBe(true);
  expect((await client.products(1, 100, [0, 1])).count).toBe(0);
  expect(
    (await client.products()).list.some((row) => row.product_id === id),
  ).toBe(true);
  expect(network).not.toHaveBeenCalled();
});

it("测试库不访问真实接口", () => {
  vi.stubEnv("DATABASE_URL", "postgres://localhost/db_mock");
  expect(() => configuredXianyuClient()).toThrow("测试库");
});
