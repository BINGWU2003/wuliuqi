import { beforeEach, describe, expect, it, vi } from "vitest";
import { XIANYU_REMOTE_STATUS, XIANYU_SYNC_STATE } from "@wuliuqi/types";

const { prismaMock } = vi.hoisted(() => {
  const mock = {
    $transaction: vi.fn(),
    $executeRaw: vi.fn(),
    xianyuProduct: {
      findUnique: vi.fn(),
      findUniqueOrThrow: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      groupBy: vi.fn(),
      count: vi.fn(),
    },
    xianyuShop: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      upsert: vi.fn(),
    },
    xianyuPublishTemplate: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      upsert: vi.fn(),
    },
    xianyuAlert: {
      findUnique: vi.fn(),
      upsert: vi.fn(),
      deleteMany: vi.fn(),
    },
    xianyuSyncLog: {
      create: vi.fn(),
    },
    xianyuTask: {
      create: vi.fn(),
      createMany: vi.fn(),
    },
    apiAudit: {
      create: vi.fn(),
    },
    gameAttributeDefinition: {
      findMany: vi.fn(),
    },
    codmEmail: {
      findFirst: vi.fn(),
      updateMany: vi.fn(),
    },
    sequenceCounter: {
      update: vi.fn(),
    },
  };
  return { prismaMock: mock };
});

vi.mock("@wuliuqi/db", () => ({
  prisma: prismaMock,
}));

import {
  applyProductEnrichment,
  deleteXianyuProduct,
  sellXianyuProduct,
  syncProductById,
  updateXianyuProduct,
  type Gateway,
} from "./xianyu-sync";

const baseDate = new Date("2026-12-18T12:00:00.000Z");

function makeProduct(overrides: Record<string, unknown> = {}) {
  return {
    id: 1n,
    productId: "50001",
    itemId: "90001",
    shopId: "101",
    shop: { id: "101", username: "shop_user", name: "一号店", valid: true },
    title: "满神话 CODM 账号",
    description: "纯文本账号介绍信息",
    images: ["https://img.alicdn.com/1.jpg"],
    price: 299,
    xianyuUrl: "https://www.goofish.com/item?id=90001",
    remoteStatus: XIANYU_REMOTE_STATUS.listed,
    publishStatus: 3,
    stock: 1,
    remoteUpdateTime: 1700000100n,
    syncState: XIANYU_SYNC_STATE.synced,
    syncMessage: null,
    syncExpected: null,
    lastSyncedAt: baseDate,
    showInShop: false,
    ignored: false,
    serialNumber: null,
    attributes: {},
    costPrice: 100,
    soldPrice: null,
    soldAt: null,
    email: null,
    createdAt: baseDate,
    updatedAt: baseDate,
    ...overrides,
  };
}

function makeGateway(
  overrides: Partial<Record<keyof Gateway, ReturnType<typeof vi.fn>>> = {},
) {
  const mocks = {
    create: vi.fn(),
    editPrice: vi.fn(),
    edit: vi.fn(),
    publish: vi.fn(),
    deleteDraft: vi.fn(),
    downShelf: vi.fn(),
    shops: vi.fn().mockResolvedValue([
      {
        authorize_id: "101",
        user_name: "shop_user",
        shop_name: "一号店",
        is_valid: true,
      },
    ]),
    products: vi.fn().mockResolvedValue({ count: 0, list: [] }),
    detail: vi.fn().mockResolvedValue({
      product_id: "50001",
      title: "满神话 CODM 账号",
      product_status: 22,
      publish_status: 3,
      price: 29900,
      stock: 1,
      update_time: 1700000100,
      publish_shop: [
        {
          user_name: "shop_user",
          item_id: "90001",
          title: "满神话 CODM 账号",
          content: "纯文本账号介绍信息",
          images: ["https://img.alicdn.com/1.jpg"],
        },
      ],
    }),
    ...overrides,
  };
  return { sdk: mocks as unknown as Gateway, mocks };
}

beforeEach(() => {
  vi.resetAllMocks();
  process.env.XIANYU_WRITE_ENABLED = "true";
  prismaMock.$transaction.mockImplementation(async (callback) =>
    callback(prismaMock),
  );
  prismaMock.gameAttributeDefinition.findMany.mockResolvedValue([]);
});

describe("闲鱼为核心的双向同步与直写引擎", () => {
  it("仅更新本地扩展字段时不调用闲管家 API，并在首次开启 showInShop 时自动生成编号", async () => {
    const { sdk, mocks } = makeGateway();
    prismaMock.xianyuProduct.findUnique.mockResolvedValue(makeProduct());
    prismaMock.sequenceCounter.update.mockResolvedValue({ currentValue: 12n });
    prismaMock.xianyuProduct.update.mockResolvedValue(
      makeProduct({
        showInShop: true,
        serialNumber: "#CODM-12",
        costPrice: 150,
      }),
    );

    const updated = await updateXianyuProduct(
      1,
      { showInShop: true, costPrice: 150 },
      1,
      sdk,
    );

    expect(mocks.detail).not.toHaveBeenCalled();
    expect(mocks.edit).not.toHaveBeenCalled();
    expect(mocks.editPrice).not.toHaveBeenCalled();
    expect(prismaMock.sequenceCounter.update).toHaveBeenCalledOnce();
    expect(updated.showInShop).toBe(true);
    expect(updated.serialNumber).toBe("#CODM-12");
  });

  it("仅改价时校验远端版本后直调 editPrice 并进入 verifying 状态", async () => {
    const { sdk, mocks } = makeGateway();
    prismaMock.xianyuProduct.findUnique.mockResolvedValue(makeProduct());
    prismaMock.xianyuProduct.update.mockResolvedValue(
      makeProduct({
        price: 350,
        syncState: XIANYU_SYNC_STATE.verifying,
      }),
    );

    const updated = await updateXianyuProduct(
      1,
      { price: 350, expectedRemoteUpdateTime: 1700000100 },
      1,
      sdk,
    );

    expect(mocks.detail).toHaveBeenCalledWith("50001");
    expect(mocks.editPrice).toHaveBeenCalledWith("50001", 35000);
    expect(mocks.edit).not.toHaveBeenCalled();
    expect(prismaMock.xianyuTask.create).toHaveBeenCalledOnce();
    expect(updated.syncState).toBe(XIANYU_SYNC_STATE.verifying);
  });

  it("闲鱼端刚刚更新过时，乐观锁拦截写入并自动刷新远端最新内容", async () => {
    const { sdk, mocks } = makeGateway({
      detail: vi.fn().mockResolvedValue({
        product_id: "50001",
        title: "闲鱼App刚改的新标题",
        product_status: 22,
        publish_status: 3,
        price: 39900,
        stock: 1,
        update_time: 1700000999,
        publish_shop: [
          {
            user_name: "shop_user",
            item_id: "90001",
            title: "闲鱼App刚改的新标题",
            content: "纯文本账号介绍信息",
            images: ["https://img.alicdn.com/1.jpg"],
          },
        ],
      }),
    });
    prismaMock.xianyuProduct.findUnique.mockResolvedValue(makeProduct());
    prismaMock.xianyuProduct.update.mockResolvedValue(
      makeProduct({ title: "闲鱼App刚改的新标题", price: 399 }),
    );

    await expect(
      updateXianyuProduct(1, { price: 350 }, 1, sdk),
    ).rejects.toMatchObject({ code: "STALE_LISTING", status: 409 });

    expect(mocks.editPrice).not.toHaveBeenCalled();
    expect(prismaMock.xianyuProduct.update).toHaveBeenCalled();
  });

  it("闲鱼同步发现已售出时自动关闭前台展示、释放邮箱并提示补录成交价", async () => {
    const { sdk } = makeGateway({
      detail: vi.fn().mockResolvedValue({
        product_id: "50001",
        title: "满神话 CODM 账号",
        product_status: XIANYU_REMOTE_STATUS.sold,
        publish_status: 4,
        price: 29900,
        stock: 0,
        update_time: 1700000200,
        publish_shop: [
          {
            user_name: "shop_user",
            item_id: "90001",
            title: "满神话 CODM 账号",
            content: "纯文本账号介绍信息",
            images: ["https://img.alicdn.com/1.jpg"],
          },
        ],
      }),
    });
    prismaMock.xianyuProduct.findUnique.mockResolvedValue(
      makeProduct({ showInShop: true, email: "bound@163.com" }),
    );
    prismaMock.xianyuProduct.update.mockResolvedValue(
      makeProduct({
        remoteStatus: XIANYU_REMOTE_STATUS.sold,
        showInShop: false,
        email: null,
        soldAt: baseDate,
        soldPrice: null,
      }),
    );

    await syncProductById("50001", "push", sdk);

    expect(prismaMock.xianyuProduct.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          showInShop: false,
          email: null,
          remoteStatus: XIANYU_REMOTE_STATUS.sold,
        }),
      }),
    );
    expect(prismaMock.codmEmail.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          prefix: "bound",
          postfix: "@163.com",
        }),
        data: { bindStatus: 2 },
      }),
    );
    expect(prismaMock.xianyuAlert.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { key: "sale/1" },
      }),
    );
  });

  it("已上架或闲鱼App下架的商品禁止 API 删除，仅草稿支持同步删除", async () => {
    const { sdk, mocks } = makeGateway();
    prismaMock.xianyuProduct.findUnique.mockResolvedValue(
      makeProduct({
        remoteStatus: XIANYU_REMOTE_STATUS.unlisted,
        publishStatus: 4,
      }),
    );

    await expect(deleteXianyuProduct(1, 1, sdk)).rejects.toMatchObject({
      code: "DELETE_NOT_SUPPORTED",
      status: 409,
    });
    expect(mocks.deleteDraft).not.toHaveBeenCalled();
  });

  it("后台确认售出时立即停止前台展示、释放邮箱并直调闲管家下架", async () => {
    const { sdk, mocks } = makeGateway();
    prismaMock.xianyuProduct.findUnique.mockResolvedValue(
      makeProduct({ showInShop: true, email: "seller@163.com" }),
    );
    prismaMock.xianyuProduct.update.mockResolvedValue(
      makeProduct({
        showInShop: false,
        email: null,
        soldPrice: 280,
        soldAt: baseDate,
        remoteStatus: XIANYU_REMOTE_STATUS.unlisted,
        syncState: XIANYU_SYNC_STATE.verifying,
      }),
    );

    const sold = await sellXianyuProduct(1, { soldPrice: 280 }, 1, sdk);

    expect(mocks.downShelf).toHaveBeenCalledWith("50001");
    expect(prismaMock.codmEmail.updateMany).toHaveBeenCalled();
    expect(sold.soldPrice).toBe(280);
    expect(sold.showInShop).toBe(false);
  });

  it("批量属性提取开启杂项保护时，未提取到属性则跳过自动上架前台", async () => {
    prismaMock.xianyuProduct.findUnique.mockResolvedValue(
      makeProduct({
        title: "低价区注册（只要3分钟）",
        showInShop: false,
        serialNumber: null,
        attributes: {},
      }),
    );
    prismaMock.gameAttributeDefinition.findMany.mockResolvedValue([
      {
        id: 1n,
        gameKey: "codm",
        attrKey: "mythic_skins",
        label: "神话皮肤",
        type: "number",
        unit: "个",
        options: [],
        enabled: true,
        sortOrder: 1,
        deletedAt: null,
        createdAt: baseDate,
        updatedAt: baseDate,
      },
    ]);

    const res = await applyProductEnrichment(
      1,
      {},
      {
        autoShowInShop: true,
        requireAttributes: true,
        overwriteAttributes: false,
      },
    );

    expect(res.status).toBe("skipped");
    expect(res.turnedOnShop).toBe(false);
    expect(res.skippedReason).toContain("未提取到游戏属性");
    expect(prismaMock.xianyuProduct.update).not.toHaveBeenCalled();
  });

  it("批量属性提取合并补齐缺失属性并自动开启前台展示与序列号", async () => {
    prismaMock.xianyuProduct.findUnique.mockResolvedValue(
      makeProduct({
        showInShop: false,
        serialNumber: null,
        attributes: { mythic_skins: 8 },
      }),
    );
    prismaMock.gameAttributeDefinition.findMany.mockResolvedValue([
      {
        id: 1n,
        gameKey: "codm",
        attrKey: "mythic_skins",
        label: "神话皮肤",
        type: "number",
        unit: "个",
        options: [],
        enabled: true,
        sortOrder: 1,
        deletedAt: null,
        createdAt: baseDate,
        updatedAt: baseDate,
      },
      {
        id: 2n,
        gameKey: "codm",
        attrKey: "legendary_skins",
        label: "传说皮肤",
        type: "number",
        unit: "个",
        options: [],
        enabled: true,
        sortOrder: 2,
        deletedAt: null,
        createdAt: baseDate,
        updatedAt: baseDate,
      },
    ]);
    prismaMock.sequenceCounter.update.mockResolvedValue({ currentValue: 42n });
    prismaMock.xianyuProduct.update.mockResolvedValue(
      makeProduct({
        showInShop: true,
        serialNumber: "#CODM-42",
        attributes: { mythic_skins: 8, legendary_skins: 25 },
      }),
    );

    const res = await applyProductEnrichment(
      1,
      { mythic_skins: 3, legendary_skins: 25 },
      {
        autoShowInShop: true,
        requireAttributes: true,
        overwriteAttributes: false,
      },
    );

    expect(res.status).toBe("updated");
    expect(res.turnedOnShop).toBe(true);
    expect(res.serialNumber).toBe("#CODM-42");
    expect(prismaMock.xianyuProduct.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          attributes: { mythic_skins: 8, legendary_skins: 25 },
          showInShop: true,
          serialNumber: "#CODM-42",
        },
      }),
    );
  });
});
