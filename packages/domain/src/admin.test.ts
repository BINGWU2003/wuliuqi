import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ACCOUNT_SORT,
  PRODUCT_VIEW_TAB,
  XIANYU_REMOTE_STATUS,
} from "@wuliuqi/types";

const { prismaMock } = vi.hoisted(() => {
  const mock = {
    $executeRaw: vi.fn(),
    $queryRaw: vi.fn(),
    $transaction: vi.fn(),
    carousel: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    xianyuProduct: {
      count: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
    },
    codmEmail: {
      count: vi.fn(),
      create: vi.fn(),
      delete: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    gameAttributeDefinition: {
      create: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    gameEmailPostfix: {
      create: vi.fn(),
      delete: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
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
  clearAdminGameAttributeDefinitionValues,
  createAdminEmail,
  createAdminGameAttributeDefinition,
  deleteAdminGameAttributeDefinition,
  getAdminAccountStatistics,
  listAdminAccounts,
  listAdminGameAttributeDefinitions,
  updateAdminGameAttributeDefinition,
} from "./admin";

const baseDate = new Date("2026-07-07T00:00:00.000Z");

function attributeDefinitionRecord(
  patch: Partial<{
    id: bigint;
    gameKey: string;
    attrKey: string;
    label: string;
    type: string;
    unit: string | null;
    options: Array<{ label: string; value: string }>;
    enabled: boolean;
    sortOrder: number;
    deletedAt: Date | null;
  }> = {},
) {
  return {
    id: 1n,
    gameKey: "codm",
    attrKey: "mythic_skins",
    label: "神话皮肤",
    type: "number",
    unit: "个",
    options: [],
    enabled: true,
    sortOrder: 0,
    createdAt: baseDate,
    updatedAt: baseDate,
    deletedAt: null,
    ...patch,
  };
}

function productRecord(
  patch: Partial<{
    id: bigint;
    productId: string;
    itemId: string | null;
    shopId: string;
    shop: { id: string; name: string; username: string; valid: boolean };
    serialNumber: string | null;
    images: string[];
    attributes: Record<string, number | string>;
    price: number;
    costPrice: number;
    soldPrice: number | null;
    soldAt: Date | null;
    title: string;
    description: string;
    xianyuUrl: string | null;
    email: string | null;
    remoteStatus: number;
    publishStatus: number | null;
    stock: number;
    remoteUpdateTime: bigint;
    syncState: string;
    syncMessage: string | null;
    lastSyncedAt: Date;
    showInShop: boolean;
    ignored: boolean;
    createdAt: Date;
    updatedAt: Date;
  }> = {},
) {
  return {
    id: 7n,
    visibleInShop: patch.id === 1n,
    saleId: patch.soldAt ? "sale" : null,
    saleCost: patch.costPrice,
    productId: "10007",
    itemId: "20007",
    shopId: "shop1",
    shop: { id: "shop1", name: "一号店", username: "xy_shop1", valid: true },
    serialNumber: "#CODM-7",
    images: ["https://img.alicdn.com/1.jpg"],
    attributes: {},
    price: 99,
    costPrice: 60,
    soldPrice: null,
    soldAt: null,
    title: "测试商品",
    description: "纯文本描述",
    xianyuUrl: "https://www.goofish.com/item?id=20007",
    email: null,
    remoteStatus: XIANYU_REMOTE_STATUS.listed,
    publishStatus: 3,
    stock: 1,
    remoteUpdateTime: 1700000000n,
    syncState: "synced",
    syncMessage: null,
    lastSyncedAt: baseDate,
    showInShop: true,
    ignored: false,
    createdAt: baseDate,
    updatedAt: baseDate,
    ...patch,
  };
}

beforeEach(() => {
  vi.resetAllMocks();
  prismaMock.$transaction.mockImplementation(async (callback) =>
    callback(prismaMock),
  );
  prismaMock.gameEmailPostfix.findFirst.mockResolvedValue({
    id: 1n,
    gameKey: "global",
    postfix: "@163.com",
    enabled: true,
    sortOrder: 0,
    createdAt: baseDate,
    updatedAt: baseDate,
  });
});

describe("后台商品查询与统计", () => {
  it("查询商品列表并返回各状态 Tab 计数", async () => {
    prismaMock.xianyuProduct.count
      .mockResolvedValueOnce(1) // filtered total
      .mockResolvedValueOnce(10) // all
      .mockResolvedValueOnce(5) // listed
      .mockResolvedValueOnce(3) // shop
      .mockResolvedValueOnce(2) // pendingShop
      .mockResolvedValueOnce(3) // offline
      .mockResolvedValueOnce(2) // sold
      .mockResolvedValueOnce(1); // ignored
    prismaMock.xianyuProduct.findMany.mockResolvedValue([
      productRecord({
        id: 61n,
        serialNumber: null,
        showInShop: false,
        attributes: { mythic_skins: 8 },
      }),
    ]);
    prismaMock.gameAttributeDefinition.findMany.mockResolvedValue([
      attributeDefinitionRecord(),
    ]);

    const result = await listAdminAccounts({
      tab: PRODUCT_VIEW_TAB.pendingShop,
      keyword: undefined,
      shop_id: undefined,
      page: 1,
      limit: 10,
      sort: ACCOUNT_SORT.latest,
    });

    expect(result.tabCounts).toEqual({
      all: 10,
      listed: 5,
      shop: 3,
      pendingShop: 2,
      offline: 3,
      sold: 2,
      ignored: 1,
    });
    expect(result.list[0]).toMatchObject({
      id: 61,
      shopName: "一号店",
      showInShop: false,
      serialNumber: null,
      status: 1,
    });
  });

  it("前台展示按闲鱼状态说明隐藏原因，已成交优先显示", async () => {
    const rows = [
      productRecord({ remoteStatus: XIANYU_REMOTE_STATUS.draft }),
      productRecord({ remoteStatus: XIANYU_REMOTE_STATUS.soldOut, stock: 0 }),
      productRecord({ remoteStatus: XIANYU_REMOTE_STATUS.unlisted }),
      productRecord({ remoteStatus: XIANYU_REMOTE_STATUS.sold }),
      productRecord({ remoteStatus: XIANYU_REMOTE_STATUS.autoUnlisted }),
      productRecord({ remoteStatus: XIANYU_REMOTE_STATUS.deleted }),
      productRecord({ remoteStatus: 99 }),
      productRecord({
        remoteStatus: XIANYU_REMOTE_STATUS.sold,
        soldAt: baseDate,
      }),
      productRecord({ stock: 0 }),
    ];
    prismaMock.xianyuProduct.count.mockResolvedValue(rows.length);
    prismaMock.xianyuProduct.findMany.mockResolvedValue(rows);
    prismaMock.gameAttributeDefinition.findMany.mockResolvedValue([]);

    const result = await listAdminAccounts({
      keyword: undefined,
      shop_id: undefined,
      page: 1,
      limit: 10,
      sort: ACCOUNT_SORT.latest,
    });

    expect(result.list.map((item) => item.hiddenReason)).toEqual([
      "闲鱼待发布",
      "闲鱼已售罄",
      "闲鱼手动下架",
      "闲鱼售出下架",
      "闲鱼自动下架",
      "闲鱼已删除",
      "闲鱼状态未知（99）",
      "已成交",
      "无库存",
    ]);
  });

  it("支持按单字段独立筛选闲鱼状态、前台展示、售出与忽略状态", async () => {
    prismaMock.xianyuProduct.count.mockResolvedValue(0);
    prismaMock.xianyuProduct.findMany.mockResolvedValue([]);
    prismaMock.gameAttributeDefinition.findMany.mockResolvedValue([]);

    await listAdminAccounts({
      keyword: undefined,
      shop_id: undefined,
      remote_status: XIANYU_REMOTE_STATUS.listed,
      show_in_shop: true,
      sold: false,
      ignored: "all",
      page: 1,
      limit: 20,
      sort: ACCOUNT_SORT.latest,
    });

    expect(prismaMock.xianyuProduct.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          AND: [
            { showInShop: true },
            {
              saleId: null,
            },
            { remoteStatus: XIANYU_REMOTE_STATUS.listed },
          ],
        },
      }),
    );
  });

  it("业务统计正确区分待补成交价、前台可见数和实际利润", async () => {
    prismaMock.xianyuProduct.findMany.mockResolvedValue([
      productRecord({
        id: 1n,
        price: 500,
        costPrice: 300,
        remoteStatus: XIANYU_REMOTE_STATUS.listed,
        showInShop: true,
      }),
      productRecord({
        id: 2n,
        price: 400,
        costPrice: 200,
        remoteStatus: XIANYU_REMOTE_STATUS.unlisted,
        showInShop: false,
      }),
      productRecord({
        id: 3n,
        price: 600,
        costPrice: 350,
        soldPrice: 550,
        soldAt: baseDate,
        remoteStatus: XIANYU_REMOTE_STATUS.sold,
        showInShop: false,
      }),
      productRecord({
        id: 4n,
        price: 300,
        costPrice: 150,
        soldPrice: null,
        soldAt: baseDate,
        remoteStatus: XIANYU_REMOTE_STATUS.sold,
        showInShop: false,
      }),
    ]);
    prismaMock.gameAttributeDefinition.findMany.mockResolvedValue([]);

    const stats = await getAdminAccountStatistics();

    expect(stats.summary).toMatchObject({
      totalCount: 4,
      listedCount: 1,
      unlistedCount: 3,
      soldCount: 2,
      shopVisibleCount: 1,
      pendingSoldPriceCount: 1,
      soldRevenue: 550,
      soldProfit: 200, // 550 - 350 (pending soldPrice item excluded from profit cost)
    });
  });
});

describe("后台属性与邮箱管理", () => {
  it("列出属性标签并带出基于 xianyu_products 的使用数量", async () => {
    prismaMock.gameAttributeDefinition.findMany.mockResolvedValue([
      attributeDefinitionRecord(),
    ]);
    prismaMock.$queryRaw.mockResolvedValue([{ id: 1n, usageCount: 4n }]);

    const defs = await listAdminGameAttributeDefinitions("codm");
    expect(defs[0]?.usageCount).toBe(4);
  });

  it("拒绝重复属性标识并支持清空属性值", async () => {
    prismaMock.gameAttributeDefinition.findUnique.mockResolvedValue(
      attributeDefinitionRecord(),
    );
    await expect(
      createAdminGameAttributeDefinition({
        gameKey: "codm",
        attrKey: "mythic_skins",
        label: "神话皮肤",
        type: "number",
        unit: "个",
        options: [],
        enabled: true,
        sortOrder: 0,
      }),
    ).rejects.toMatchObject({ code: "DUPLICATE_ATTRIBUTE" });

    prismaMock.gameAttributeDefinition.findFirst.mockResolvedValue(
      attributeDefinitionRecord(),
    );
    prismaMock.$executeRaw.mockResolvedValue(5);
    expect(await clearAdminGameAttributeDefinitionValues(1)).toEqual({
      clearedCount: 5,
    });
  });

  it("属性被商品使用时禁止修改标识或软删除", async () => {
    prismaMock.gameAttributeDefinition.findFirst.mockResolvedValue(
      attributeDefinitionRecord(),
    );
    prismaMock.$queryRaw.mockResolvedValue([{ usageCount: 2n }]);

    await expect(
      updateAdminGameAttributeDefinition(1, { attrKey: "other_key" }),
    ).rejects.toMatchObject({ code: "ATTRIBUTE_IN_USE", status: 409 });

    await expect(deleteAdminGameAttributeDefinition(1)).rejects.toMatchObject({
      code: "ATTRIBUTE_IN_USE",
      status: 409,
    });
  });

  it("创建邮箱时检查 xianyuProduct 活跃绑定状态", async () => {
    prismaMock.codmEmail.findFirst.mockResolvedValue(null);
    prismaMock.xianyuProduct.findFirst.mockResolvedValue(null);
    prismaMock.codmEmail.create.mockResolvedValue({
      id: 10n,
      prefix: "user1",
      postfix: "@163.com",
      bindStatus: 2,
      createdAt: baseDate,
      updatedAt: baseDate,
    });

    const email = await createAdminEmail({
      gameKey: "codm",
      prefix: "user1",
      postfix: "@163.com",
      bindStatus: 2,
    });
    expect(email.bindStatus).toBe(2);
    expect(email.email).toBe("user1@163.com");
  });
});
