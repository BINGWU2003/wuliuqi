import { beforeEach, describe, expect, it, vi } from "vitest";
import { ACCOUNT_SORT, XIANYU_REMOTE_STATUS } from "@wuliuqi/types";

const { prismaMock } = vi.hoisted(() => {
  const mock = {
    xianyuProduct: {
      count: vi.fn(),
      findMany: vi.fn(),
      findFirst: vi.fn(),
    },
    gameAttributeDefinition: {
      findMany: vi.fn(),
    },
  };

  return { prismaMock: mock };
});

vi.mock("@wuliuqi/db", () => ({
  prisma: prismaMock,
}));

import {
  getShopAccountById,
  listShopAccounts,
  listShopHomeAccounts,
  listShopRecentAccountsByGame,
} from "./shop-accounts";

const baseDate = new Date("2026-07-08T00:00:00.000Z");

function productRecord(
  patch: Partial<{
    id: bigint;
    productId: string;
    itemId: string | null;
    shopId: string;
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
    id: 1n,
    productId: "9001",
    itemId: "8001",
    shopId: "101",
    serialNumber: "#CODM-1",
    images: ["https://img.alicdn.com/a.jpg"],
    attributes: {},
    price: 99,
    costPrice: 50,
    soldPrice: null,
    soldAt: null,
    title: "测试账号",
    description: "纯文本描述",
    xianyuUrl: "https://www.goofish.com/item?id=8001",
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

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(baseDate);
});

describe("商城商品查询（基于 XianyuProduct）", () => {
  it("首页仅展示 showInShop=true、未忽略且闲鱼在售的最近三个月商品", async () => {
    prismaMock.xianyuProduct.findMany.mockResolvedValue([
      productRecord({
        id: 11n,
        email: "codm11@example.com",
        serialNumber: "#CODM-11",
        createdAt: new Date("2026-07-06T00:00:00.000Z"),
      }),
      productRecord({
        id: 10n,
        serialNumber: "#CODM-10",
        createdAt: new Date("2026-07-03T00:00:00.000Z"),
      }),
    ]);
    prismaMock.gameAttributeDefinition.findMany.mockResolvedValue([]);

    const result = await listShopHomeAccounts({ limit: 1, months: 3 });

    expect(prismaMock.xianyuProduct.findMany).toHaveBeenCalledWith({
      where: {
        showInShop: true,
        ignored: false,
        remoteStatus: XIANYU_REMOTE_STATUS.listed,
        visibleInShop: true,
        saleId: null,
        createdAt: { gte: new Date("2026-04-08T00:00:00.000Z") },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 2,
    });
    expect(result.list.map((a) => a.serialNumber)).toEqual(["#CODM-11"]);
    expect(result.list[0]).not.toHaveProperty("email");
    expect(result.nextCursor).toBeTruthy();
  });

  it("列表页支持属性筛选并自动隐藏邮箱", async () => {
    prismaMock.xianyuProduct.count.mockResolvedValue(1);
    prismaMock.xianyuProduct.findMany.mockResolvedValue([
      productRecord({
        id: 61n,
        serialNumber: "#CODM-61",
        email: "secret@example.com",
        attributes: { mythic_skins: 12 },
      }),
    ]);
    prismaMock.gameAttributeDefinition.findMany.mockResolvedValue([
      attributeDefinitionRecord(),
    ]);

    const result = await listShopAccounts({
      game_key: "codm",
      keyword: undefined,
      page: 1,
      limit: 12,
      status: 1,
      sort: ACCOUNT_SORT.latest,
      mythic_min: 10,
    });

    expect(prismaMock.xianyuProduct.count).toHaveBeenCalledWith({
      where: {
        AND: [
          {
            showInShop: true,
            ignored: false,
            remoteStatus: XIANYU_REMOTE_STATUS.listed,
            visibleInShop: true,
            saleId: null,
          },
          {
            attributes: {
              path: ["mythic_skins"],
              gte: 10,
            },
          },
        ],
      },
    });
    expect(result.list[0]).toMatchObject({
      serialNumber: "#CODM-61",
      status: 1,
    });
    expect(result.list[0]).not.toHaveProperty("email");
  });

  it("详情页拒绝未开启前台展示且无编号的商品", async () => {
    prismaMock.xianyuProduct.findFirst.mockResolvedValue(null);
    prismaMock.gameAttributeDefinition.findMany.mockResolvedValue([]);

    const account = await getShopAccountById(99);
    expect(account).toBeNull();
    expect(prismaMock.xianyuProduct.findFirst).toHaveBeenCalledWith({
      where: {
        id: 99,
        ignored: false,
        showInShop: true,
        remoteStatus: 22,
        visibleInShop: true,
        saleId: null,
      },
    });
  });

  it("首页分区只查询最近三个月可见商品", async () => {
    prismaMock.xianyuProduct.findMany.mockResolvedValue([
      productRecord({ id: 62n, serialNumber: "#CODM-62" }),
    ]);
    prismaMock.gameAttributeDefinition.findMany.mockResolvedValue([]);

    const accounts = await listShopRecentAccountsByGame("codm", {
      limit: 6,
      months: 3,
    });

    expect(accounts).toHaveLength(1);
    expect(accounts[0]?.serialNumber).toBe("#CODM-62");
    expect(accounts[0]).not.toHaveProperty("email");
  });
});
