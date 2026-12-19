import { describe, it, expect, vi } from "vitest";
import { prisma } from "@wuliuqi/db";
import {
  createXianyuProduct,
  runSync,
  syncProductById,
  updateXianyuProduct,
  resolveReview,
  inspectMirror,
  applyMirrorBatch,
  sellXianyuProduct,
  putTemplate,
  publicationProgress,
  resumePublication,
  restockAndPublish,
  type Gateway,
} from "./xianyu-sync";
import { getShopAccountById } from "./shop-accounts";
function fixture() {
  const productId = String(
    9100000000000000n +
      BigInt(Date.now()) +
      BigInt(Math.floor(Math.random() * 1e6)),
  );
  const detail = {
    product_id: productId,
    item_biz_type: 2,
    spec_type: 1,
    sp_biz_type: 1,
    product_status: 22,
    publish_status: 3,
    price: 19999,
    original_price: 0,
    stock: 1,
    update_time: 1700000010,
    title: "合成商品",
    publish_shop: [
      {
        status: 1,
        user_name: "seller",
        item_id: "9007199254740993",
        content: "隔离环境演练数据",
        images: ["https://example.invalid/test.png"],
      },
    ],
  };
  const mocks = {
    detail: vi.fn(async () => structuredClone(detail)),
    shops: vi.fn(async () => [
      {
        authorize_id: "101",
        user_name: "seller",
        shop_name: "测试",
        is_valid: true,
        authorize_expires: 2100000000,
        item_biz_types: "2",
      },
    ]),
    editPrice: vi.fn(),
    downShelf: vi.fn(),
    inventory: vi.fn(),
    publish: vi.fn(),
  };
  const sdk = mocks as unknown as Gateway;
  const sync = async (status?: number, ps = 3, source = "sync") => {
    if (status != null)
      Object.assign(detail, {
        product_status: status,
        publish_status: ps,
        update_time: detail.update_time + 1,
      });
    return (await syncProductById(productId, source, sdk)).product!;
  };
  return { productId, detail, sdk, sync, mocks };
}
describe.skipIf(process.env.MIRROR_TEST !== "1")("隔离库商品镜像", () => {
  const check = () => {
    const db = new URL(process.env.DATABASE_URL!);
    if (
      db.hostname !== "127.0.0.1" ||
      db.pathname !== "/mirror_mock" ||
      db.username !== "mirror"
    )
      throw Error("需要独立演练库");
    process.env.XIANYU_WRITE_ENABLED = "true";
  };
  it("本地扩展、人工核实、重复消费及撤销按轮次隔离", async () => {
    check();
    const { sync, sdk, mocks, productId } = fixture();
    const row = await sync();
    const id = Number(row.id);
    expect(row.price.toNumber()).toBe(199.99);
    expect(row.originalPrice?.toNumber()).toBe(0);
    expect(row.productId).toBe(productId);
    expect(row.itemId).toBe("9007199254740993");
    const updated = await updateXianyuProduct(
      id,
      { showInShop: true, costPrice: 0 },
      1,
      sdk,
    );
    expect(mocks.detail).toHaveBeenCalledTimes(1);
    expect(updated.serialNumber).toBeTruthy();
    expect(updated.visibleInShop).toBe(true);
    const email = productId + "@example.invalid";
    const pooled = await prisma.codmEmail.create({
      data: { prefix: productId, postfix: "@example.invalid" },
    });
    await updateXianyuProduct(id, { email }, 1, sdk);
    expect(
      (await prisma.codmEmail.findUniqueOrThrow({ where: { id: pooled.id } }))
        .bindStatus,
    ).toBe(1);
    expect(await getShopAccountById(id)).not.toHaveProperty("email");
    const down = await sync(31, 4);
    expect(down).toMatchObject({
      review: "down",
      showInShop: true,
      visibleInShop: false,
      email,
      saleId: null,
    });
    await resolveReview(
      id,
      1,
      "dismiss",
      "暂时下架",
      down.updatedAt.toISOString(),
    );
    expect((await sync()).review).toBeNull();
    await sync(22);
    expect((await sync(23, 5)).review).toBe("stock");
    await sync(22);
    await Promise.all([sync(33, 4), sync()]);
    const sold = await sync();
    expect(sold).toMatchObject({
      saleSource: "xianyu",
      soldPrice: null,
      soldAt: null,
      email: null,
      visibleInShop: false,
      showInShop: true,
    });
    expect(await prisma.productSale.count({ where: { localId: id } })).toBe(1);
    expect(
      await prisma.productEmailHistory.count({
        where: { localId: id, newEmail: null },
      }),
    ).toBe(1);
    expect(
      (await prisma.codmEmail.findUniqueOrThrow({ where: { id: pooled.id } }))
        .bindStatus,
    ).toBe(2);
    expect(await getShopAccountById(id)).toBeNull();
    await resolveReview(
      id,
      1,
      "revoke",
      "演练撤销",
      sold.updatedAt.toISOString(),
    );
    expect((await sync()).saleId).toBeNull();
    await sync(22);
    expect((await sync(33, 4)).saleId).toBeTruthy();
    expect(await prisma.productSale.count({ where: { localId: id } })).toBe(2);
  }, 30000);
  it("远端改价异步核实、预览失效、手动成交和下架失败", async () => {
    check();
    const { sync, detail, sdk, mocks } = fixture();
    const id = Number((await sync()).id);
    const changed = await updateXianyuProduct(id, { price: 350 }, 1, sdk);
    expect(mocks.editPrice).toHaveBeenCalledWith(detail.product_id, 35000);
    expect(changed.syncState).toBe("verifying");
    expect(changed.price).toBe(199.99);
    detail.price = 35000;
    expect((await sync(22)).syncState).toBe("synced");
    const preview = await inspectMirror(id, true, undefined, sdk);
    detail.price = 50000;
    await expect(
      applyMirrorBatch([preview], "repair", 1, undefined, sdk),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      updateXianyuProduct(id, { price: 600 }, 1, sdk),
    ).rejects.toMatchObject({ status: 409 });
    expect(mocks.editPrice).toHaveBeenCalledTimes(1);
    mocks.downShelf.mockRejectedValueOnce(new Error("模拟失败"));
    const sale = await sellXianyuProduct(
      id,
      {
        soldPrice: 280,
        saleSource: "wechat",
        soldAt: new Date().toISOString(),
      },
      1,
      sdk,
    );
    expect(mocks.downShelf).toHaveBeenCalledOnce();
    expect(sale).toMatchObject({
      soldPrice: 280,
      visibleInShop: false,
      saleSource: "wechat",
    });
    expect((await sync(33, 4)).saleId).toBe(sale.saleId);
  }, 30000);
  it("历史基线、未知状态、归属歧义和变更快照", async () => {
    check();
    const { sync, detail, sdk } = fixture();
    const initial = await sync(33, 4, "full");
    expect(initial).toMatchObject({ saleId: null, review: "history" });
    await sync();
    expect(
      await prisma.productSnapshot.count({ where: { localId: initial.id } }),
    ).toBe(1);
    expect((await sync(37)).protection).toBe("unknown");
    detail.publish_shop.push({ ...detail.publish_shop[0]! });
    expect((await sync(22)).protection).toBe("listing");
    expect((await sync(-1, -1)).saleId).toBeNull();
    expect(
      await prisma.productSnapshot.count({ where: { localId: initial.id } }),
    ).toBe(4);
    const profile = {
      item_biz_type: 2,
      sp_biz_type: 1,
      channel_cat_id: "demo",
      shops: [{ authorize_id: "101", province: 1, city: 2, district: 3 }],
      title: "禁止复制",
    };
    const template = await putTemplate(
      "101",
      "演练" + fixture().productId,
      profile,
      true,
      undefined,
      { gateway: sdk },
    );
    expect(template.profile).not.toHaveProperty("title");
  });
  it("定时上架只提交一次，排期等待期间保持隐藏", async () => {
    check();
    const { sync, sdk, mocks, detail } = fixture();
    const id = Number((await sync(21, 2)).id);
    const schedule = "2099-01-01 09:00:00";
    await updateXianyuProduct(id, { schedule }, 1, sdk);
    expect(mocks.publish).toHaveBeenCalledWith(
      detail.product_id,
      ["seller"],
      schedule,
    );
    Object.assign(detail, { specify_publish_time: schedule });
    expect(await sync(21, 2)).toMatchObject({
      syncState: "verifying",
      visibleInShop: false,
    });
    await expect(
      updateXianyuProduct(id, { schedule }, 1, sdk),
    ).rejects.toMatchObject({ status: 409 });
    expect(mocks.publish).toHaveBeenCalledTimes(1);
    expect((await sync(22)).syncState).toBe("synced");
  });
  it("相同数据不产生新版本，缺字段保留旧值，旧读数不覆盖变更", async () => {
    check();
    const { sync, detail, sdk } = fixture();
    const row = await sync();
    const id = Number(row.id);
    const same = await sync();
    expect(same.updatedAt).toEqual(row.updatedAt);
    const price = detail.price;
    detail.price = 1;
    await sync();
    detail.price = price;
    const third = await sync();
    expect(third.snapshotId).not.toEqual(row.snapshotId);
    expect(await prisma.productSnapshot.count({ where: { localId: id } })).toBe(
      3,
    );
    detail.update_time--;
    detail.price = 95;
    expect((await sync()).price.toNumber()).toBe(199.99);
    detail.update_time += 2;
    Reflect.deleteProperty(detail.publish_shop[0]!, "content");
    const partial = await sync();
    expect(partial.description).toBe("隔离环境演练数据");
    Object.assign(detail.publish_shop[0]!, { content: null });
    expect((await sync(22)).description).toBe("");
    await updateXianyuProduct(id, { merchant: { stock: 0 } }, 1, sdk);
    expect((await sync(23, 5)).saleId).toBeNull();
  });
  it("发布失败回调不改在售状态，发布成功后迟到通知不回退", async () => {
    check();
    const { sync, sdk, detail } = fixture();
    const row = await sync(21, 2);
    const id = Number(row.id);
    await updateXianyuProduct(id, { status: 1 }, 1, sdk);
    const callback = () =>
      syncProductById(detail.product_id, "push", sdk, undefined, false, {
        task_result: 2,
        task_type: 10,
        task_time: Math.floor(Date.now() / 1000),
        err_code: "400",
        user_name: "seller",
      });
    expect((await callback()).product).toMatchObject({
      remoteStatus: 21,
      syncState: "failed",
      visibleInShop: false,
    });
    await sync(22);
    expect((await callback()).product).toMatchObject({
      remoteStatus: 22,
      syncState: "synced",
    });
  });
  it("普通建品核对类目必选项，先落草稿再上架，未回查不预写状态", async () => {
    check();
    const { detail, sdk, productId, mocks } = fixture();
    Object.assign(detail, { product_status: 21, publish_status: 2 });
    const create = vi.fn(async () => ({
      product_id: productId,
      product_status: 21,
    }));
    const gateway = {
      ...sdk,
      create,
      categories: async () => [{ sp_biz_type: 1, channel_cat_id: "demo" }],
      properties: async () => [
        {
          property_id: "a",
          property_name: "选项",
          required: 1,
          items: [{ value_id: "1", value_name: "一" }],
        },
      ],
    } as unknown as Gateway;
    const input = {
      shopId: "101",
      price: 199.99,
      images: ["https://example.invalid/image.png"],
      title: "合成商品",
      description: "隔离环境测试商品",
      showInShop: true,
      publishNow: true,
      attributes: {},
      requestId: crypto.randomUUID(),
    };
    await syncProductById(productId, "full", gateway);
    const profile = {
      item_biz_type: 2,
      stock: 42,
      sp_biz_type: 1,
      channel_cat_id: "demo",
      shops: [{ authorize_id: "101", province: 1, city: 2, district: 3 }],
    };
    const original = await putTemplate(
      "101",
      productId,
      profile,
      true,
      undefined,
      { gateway },
    );
    expect(original.validity).toBe("incomplete");
    await expect(createXianyuProduct(input, 1, gateway)).rejects.toMatchObject({
      code: "CATEGORY",
    });
    expect(create).not.toHaveBeenCalled();
    const template = await putTemplate(
      "101",
      productId,
      {
        ...profile,
        channel_pv: [
          {
            property_id: "a",
            property_name: "选项",
            value_id: "1",
            value_name: "一",
          },
        ],
      },
      true,
      undefined,
      { id: original.id, version: original.version, gateway },
    );
    expect(template.validity).toBe("valid");
    expect(template.profile).not.toHaveProperty("stock");
    await expect(
      createXianyuProduct({ ...input, templateVersion: 1 }, 1, gateway),
    ).rejects.toMatchObject({ code: "TEMPLATE" });
    const product = await createXianyuProduct(input, 1, gateway);
    expect(await createXianyuProduct(input, 1, gateway)).toMatchObject({
      id: product.id,
    });
    expect(create).toHaveBeenCalledWith(
      expect.not.objectContaining({ attributes: {} }),
      expect.objectContaining({ stock: 1 }),
      expect.any(Array),
    );
    await expect(
      createXianyuProduct({ ...input, title: "改动" }, 1, gateway),
    ).rejects.toMatchObject({ code: "REQUEST_CHANGED" });
    const unknown = vi.fn(async () => {
      throw Error("timeout");
    });
    const other = { ...input, requestId: crypto.randomUUID() };
    for (let i = 0; i < 2; i++)
      await expect(
        createXianyuProduct(other, 1, { ...gateway, create: unknown }),
      ).rejects.toMatchObject({ code: "PUBLICATION_PENDING" });
    expect(unknown).toHaveBeenCalledTimes(1);
    const [op] = await publicationProgress("admin/1", other.requestId);
    expect(op?.stage).toBe("unknown");
    await expect(
      resumePublication(op!.id, "admin/2", {}, gateway),
    ).rejects.toThrow();
    expect(product).toMatchObject({
      productStatus: 21,
      publishStatus: 2,
      syncState: "verifying",
      visibleInShop: false,
    });
    expect(mocks.publish).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledTimes(1);
  });
  it("模板删除与首次本地保存冲突后，原操作仍可继续且不会重复创建", async () => {
    check();
    const { sdk, productId, detail, mocks } = fixture();
    const competitor = fixture(),
      occupied = await competitor.sync();
    const email = productId + "@example.invalid";
    await prisma.codmEmail.create({
      data: { prefix: productId, postfix: "@example.invalid" },
    });
    Object.assign(detail, { product_status: 21, publish_status: 2 });
    const create = vi.fn(async () => {
      await updateXianyuProduct(
        Number(occupied.id),
        { email },
        1,
        competitor.sdk,
      );
      return { product_id: productId, product_status: 21 };
    });
    const gateway = {
      ...sdk,
      create,
      categories: async () => [{ sp_biz_type: 1, channel_cat_id: "demo" }],
      properties: async () => [],
    } as unknown as Gateway;
    const raw = {
      item_biz_type: 2,
      sp_biz_type: 1,
      channel_cat_id: "demo",
      shops: [{ authorize_id: "101", province: 1, city: 2, district: 3 }],
    };
    const t = await putTemplate("101", productId, raw, false, undefined, {
      gateway,
    });
    const input = {
      shopId: "101",
      templateId: t.id,
      requestId: crypto.randomUUID(),
      price: 199.99,
      images: ["https://example.invalid/a"],
      title: "测试",
      description: "测试商品描述",
      costPrice: 0,
      showInShop: false,
      publishNow: true,
      email,
      attributes: {},
    };
    const results = await Promise.allSettled([
      createXianyuProduct(input, 1, gateway),
      createXianyuProduct(input, 1, gateway),
    ]);
    expect(results.every((r) => r.status === "rejected")).toBe(true);
    expect(create).toHaveBeenCalledTimes(1);
    expect(mocks.publish).not.toHaveBeenCalled();
    const [op] = await publicationProgress("admin/1", input.requestId);
    expect(op).toMatchObject({ stage: "local", productId });
    await putTemplate("101", t.name, raw, false, undefined, {
      operation: "delete",
      id: t.id,
      version: t.version,
      gateway,
    });
    const result = await resumePublication(
      op!.id,
      "admin/1",
      { email: null },
      gateway,
    );
    expect(result).toMatchObject({ costPrice: 0, showInShop: false });
    expect(mocks.publish).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledTimes(1);
    Object.assign(detail, {
      product_status: 22,
      publish_status: 3,
      update_time: detail.update_time + 1,
    });
    await syncProductById(productId, "verify", gateway);
    expect(
      await prisma.publicationRequest.findUnique({ where: { id: op!.id } }),
    ).toMatchObject({
      stage: "done",
      pending: null,
      snapshot: { templateId: t.id },
    });
    expect((await competitor.sync()).email).toBe(email);
  }, 15000);
  it("恢复库存先回查，再上架，库存未生效不发布", async () => {
    check();
    for (const effective of [true, false]) {
      const { sync, sdk, mocks, detail } = fixture();
      detail.stock = 0;
      const row = await sync(23, 5, "full");
      mocks.inventory.mockImplementation(async () => {
        if (effective) detail.stock = 1;
        detail.update_time++;
      });
      const call = restockAndPublish(
        Number(row.id),
        row.updatedAt.toISOString(),
        1,
        undefined,
        sdk,
      );
      if (effective) await call;
      else await expect(call).rejects.toMatchObject({ code: "STOCK" });
      expect(mocks.inventory).toHaveBeenCalledTimes(1);
      expect(mocks.publish).toHaveBeenCalledTimes(effective ? 1 : 0);
    }
  });
  it("并发设置默认模板、重名和版本冲突", async () => {
    check();
    const { sync, sdk, productId } = fixture();
    await sync();
    const profile = { item_biz_type: 2, shops: [{ authorize_id: "101" }] };
    const save = (name: string) =>
      putTemplate("101", name, profile, false, undefined, { gateway: sdk });
    const a = await save(productId),
      b = await save(productId + "x");
    expect(a.validity).toBe("incomplete");
    await expect(save(productId)).rejects.toMatchObject({ code: "NAME" });
    await Promise.all(
      [a, b].map((t) =>
        putTemplate("101", t.name, profile, true, undefined, {
          operation: "default",
          id: t.id,
          version: t.version,
          gateway: sdk,
        }),
      ),
    );
    expect(
      await prisma.xianyuPublishTemplate.count({
        where: { shopId: "101", isDefault: true },
      }),
    ).toBe(1);
    await expect(
      putTemplate("101", a.name, profile, false, undefined, {
        id: a.id,
        version: a.version,
        gateway: sdk,
      }),
    ).rejects.toMatchObject({ code: "STALE_LISTING" });
  });
  it("全量超限分窗、断点任务去重、回查列表外商品", async () => {
    check();
    const { sdk, detail, productId } = fixture();
    const known = fixture();
    await known.sync();
    const read = vi.fn(async (id: string) => {
      const stored = await prisma.productSnapshot.findFirst({
        where: { product: { productId: id } },
        orderBy: { observedAt: "desc" },
      });
      if (stored) return JSON.parse(stored.payloadText);
      const old = await prisma.xianyuProduct.findUnique({
        where: { productId: id },
      });
      return {
        ...detail,
        product_id: id,
        product_status: old?.remoteStatus ?? 22,
        publish_status: old?.publishStatus ?? 3,
      };
    });
    const scan = vi.fn(
      async (_page?: number, _size?: number, window?: number[]) =>
        window
          ? {
              count: 1,
              list: [{ ...detail, update_time: window[0], source: 12 }],
            }
          : { count: 10001, list: [] },
    );
    const gateway = {
      ...sdk,
      detail: read,
      products: scan,
    } as unknown as Gateway;
    await runSync({ manual: "full" }, gateway);
    expect(scan).toHaveBeenCalledTimes(3);
    expect(read.mock.calls.map(([id]) => id)).toContain(known.productId);
    expect(read.mock.calls.filter(([id]) => id === productId)).toHaveLength(1);
    expect(
      await prisma.xianyuTask.count({
        where: { source: "full", state: "failed" },
      }),
    ).toBe(0);
  }, 60000);
});
