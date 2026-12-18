import { it, expect, vi, afterEach } from "vitest";
import {
  processPublication,
  queuePublication,
  publicationOptions,
  savePublishTemplate,
} from "./publication";
import { createXianyuClient } from "@wuliuqi/xianyu";
import { ACCOUNT_STATUS } from "@wuliuqi/types";
const templates = vi.hoisted(() => ({
  findMany: vi.fn(async () => []),
  upsert: vi.fn(),
}));
const jobs = vi.hoisted(() => ({
  findUnique: vi.fn(),
  updateMany: vi.fn(async () => ({ count: 1 })),
}));
vi.mock("@wuliuqi/db", () => ({
  prisma: {
    xianyuPublishTemplate: templates,
    xianyuPublication: jobs,
    xianyuSync: { findUnique: async () => null },
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({ xianyuPublication: jobs }),
  },
}));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});
it("首次上架仅在选择店铺后创建任务，保留商城在售状态", async () => {
  vi.stubEnv("XIANYU_WRITE_ENABLED", "true");
  const upsert = vi.fn();
  const tx = {
    xianyuPublication: { findUnique: async () => null, upsert },
    xianyuProductMapping: { findMany: async () => [] },
  } as unknown as Parameters<typeof queuePublication>[0];
  const account = {
    id: 1n,
    status: ACCOUNT_STATUS.listed,
    publishShopId: null,
  } as unknown as Parameters<typeof queuePublication>[1];
  expect(await queuePublication(tx, account, "status")).toBe(account);
  expect(upsert).not.toHaveBeenCalled();
  expect(await queuePublication(tx, account, "save", "1")).toBe(account);
  expect(upsert).toHaveBeenCalledWith(
    expect.objectContaining({
      create: expect.objectContaining({ state: "queued" }),
    }),
  );
});
it("只展示有效店铺且默认不选中，保存模板时只提取指定店铺的地区", async () => {
  vi.stubEnv("XIANYU_WRITE_ENABLED", "true");
  const sdk = createXianyuClient("test", "test", async (url) =>
    Response.json({
      code: 0,
      data: (url instanceof Request ? url.url : url.toString()).includes(
        "/list?",
      )
        ? {
            list: [
              { authorize_id: 1, user_name: "one", is_valid: true },
              { authorize_id: 2, user_name: "two", is_valid: false },
            ],
          }
        : {
            product_id: "123",
            product_status: 22,
            update_time: 12,
            price: 100,
            title: "test",
            stock: 1,
            item_biz_type: 1,
            sp_biz_type: 2,
            channel_cat_id: "cat",
            publish_shop: [
              { user_name: "one", province: 1, city: 2, district: 3 },
              { user_name: "two", province: 4, city: 5, district: 6 },
            ],
          },
    }),
  );
  expect((await publicationOptions(undefined, sdk)).shops).toMatchObject([
    { id: "1", selected: false },
  ]);
  await expect(savePublishTemplate("123", "1", 11, sdk)).rejects.toMatchObject({
    code: "STALE_LISTING",
  });
  await savePublishTemplate("123", "1", 12, sdk);
  expect(templates.upsert.mock.calls[0]?.[0]).toMatchObject({
    create: {
      shopId: "1",
      profile: { shops: [{ authorize_id: "1", district: 3 }] },
    },
  });
});
it("模板缺失时记录失败原因，不提交商品也不修改商城状态", async () => {
  vi.stubEnv("XIANYU_WRITE_ENABLED", "true");
  jobs.findUnique.mockResolvedValue({
    state: "queued",
    version: 1,
    target: ACCOUNT_STATUS.listed,
    account: {
      status: ACCOUNT_STATUS.listed,
      title: "测试账号",
      describe: "测试商品详细描述",
      images: ["https://example.com/a.png"],
      price: 99,
      publishShopId: "1",
    },
  });
  const send = vi.fn(async () =>
    Response.json({
      code: 0,
      data: { list: [{ authorize_id: 1, user_name: "one", is_valid: true }] },
    }),
  );
  expect(
    await processPublication(
      1,
      "auto",
      createXianyuClient("test", "test", send),
    ),
  ).toBe("failed");
  expect(send).toHaveBeenCalledTimes(1);
  expect(jobs.updateMany).toHaveBeenLastCalledWith(
    expect.objectContaining({
      data: { state: "failed", message: expect.stringContaining("模板") },
    }),
  );
});
