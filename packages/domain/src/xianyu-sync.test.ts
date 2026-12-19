import { beforeEach, describe, expect, it, vi } from "vitest";
import { XIANYU_REMOTE_STATUS, XIANYU_SYNC_STATE } from "@wuliuqi/types";

const { prismaMock } = vi.hoisted(() => {
  const mock = {
    $transaction: vi.fn(),
    $executeRaw: vi.fn(),
    $queryRaw: vi.fn(),
    productExtension: { update: vi.fn(), findUniqueOrThrow: vi.fn() },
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
      count: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
      upsert: vi.fn(),
      deleteMany: vi.fn(),
    },
    xianyuSyncLog: {
      create: vi.fn(),
    },
    xianyuSync: { findUnique: vi.fn() },
    xianyuTask: {
      count: vi.fn(),
      findMany: vi.fn(),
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
  syncDetails,
  syncOverview,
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
  prismaMock.productExtension.findUniqueOrThrow.mockResolvedValue({
    visibilityChosen: false,
  });
  prismaMock.xianyuProduct.findUniqueOrThrow.mockImplementation((x) =>
    prismaMock.xianyuProduct.findUnique(x),
  );
  process.env.XIANYU_WRITE_ENABLED = "true";
  prismaMock.$transaction.mockImplementation(async (callback) =>
    callback(prismaMock),
  );
  prismaMock.gameAttributeDefinition.findMany.mockResolvedValue([]);
});

describe("同步指标明细", () => {
  it("概况只统计数量，不加载提醒、商品和任务列表", async () => {
    prismaMock.xianyuSync.findUnique.mockResolvedValue(null);
    prismaMock.xianyuAlert.count.mockResolvedValue(24);
    prismaMock.xianyuProduct.count.mockResolvedValue(3);
    prismaMock.xianyuTask.count.mockImplementation(({ where }) =>
      Promise.resolve(where.state === "failed" ? 128 : 6),
    );
    expect(await syncOverview()).toMatchObject({
      alerts: { count: 24 },
      verifyingCount: 3,
      failedCount: 128,
      queued: 6,
    });
    expect(prismaMock.xianyuAlert.count).toHaveBeenCalledWith({
      where: { acknowledgedBy: null },
    });
    expect(prismaMock.xianyuAlert.findMany).not.toHaveBeenCalled();
    expect(prismaMock.xianyuProduct.findMany).not.toHaveBeenCalled();
    expect(prismaMock.xianyuTask.findMany).not.toHaveBeenCalled();
  });

  it("待处理只查询未读提醒，全部提醒保留已知悉记录", async () => {
    const alerts = prismaMock.xianyuAlert;
    alerts.count.mockResolvedValue(105);
    alerts.findMany.mockResolvedValue([
      {
        key: "stock/7",
        localId: 7n,
        productId: "9001",
        message: "库存大于 1",
        updatedAt: baseDate,
        acknowledgedBy: null,
      },
    ]);
    const result = await syncDetails("alerts", 6, 20);
    expect(alerts.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { acknowledgedBy: null },
        skip: 100,
        take: 20,
      }),
    );
    expect(alerts.count).toHaveBeenCalledWith({
      where: { acknowledgedBy: null },
    });
    expect(result.list[0]).toMatchObject({
      id: "stock/7",
      localId: "7",
      acknowledged: false,
      updatedAt: baseDate.toISOString(),
    });
    await syncDetails("allAlerts", 1, 10);
    expect(alerts.count).toHaveBeenLastCalledWith({ where: {} });
  });

  it("等待确认只显示当前待确认商品，不暴露写入参数", async () => {
    const products = prismaMock.xianyuProduct;
    products.count.mockResolvedValue(1);
    products.findMany.mockResolvedValue([
      makeProduct({
        syncExpected: { action: "downShelf", patch: { stock: 3 } },
      }),
    ]);
    const result = await syncDetails("verifying", 1, 20);
    expect(products.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { syncState: "verifying" },
      }),
    );
    expect(result.list[0]).toMatchObject({ action: "downShelf", localId: "1" });
    expect(result.list[0]).not.toHaveProperty("syncExpected");
  });

  it("同步失败使用独立的失败筛选和总数，支持超过 50 条的分页", async () => {
    const tasks = prismaMock.xianyuTask;
    tasks.count.mockResolvedValue(128);
    tasks.findMany.mockResolvedValue([]);
    const result = await syncDetails("failed", 4, 20);
    expect(result.count).toBe(128);
    expect(tasks.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { state: "failed" },
        skip: 60,
        take: 20,
      }),
    );
    await syncDetails("queue", 1, 10);
    expect(tasks.count).toHaveBeenLastCalledWith({ where: {} });
  });
});

describe("闲鱼为核心的双向同步与直写引擎", () => {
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
    expect(prismaMock.productExtension.update).not.toHaveBeenCalled();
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
    prismaMock.productExtension.update.mockResolvedValue(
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
    expect(prismaMock.productExtension.update).toHaveBeenCalledWith(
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
