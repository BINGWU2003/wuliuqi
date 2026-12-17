import { beforeEach, describe, expect, it } from "vitest";
import {
  ACCOUNT_STATUS,
  GAME_KEY,
  type PublicShopAccount,
} from "@wuliuqi/types";
import {
  __resetBrowsePositionForTest,
  armListRestore,
  BROWSE_SNAPSHOT_TTL_MS,
  clearBrowseSnapshot,
  consumeListRestoreSnapshot,
  getAccountCardId,
  getBrowseReturnOrigin,
  getBrowseSnapshot,
  getListReturnLabel,
  isAccountDetailPath,
  isSupportedListPath,
  MAX_BROWSE_SNAPSHOTS,
  normalizeBrowseUrl,
  recordListToDetailTransition,
  RESTORE_INTENT_TTL_MS,
  saveBrowseSnapshot,
  syncReturnOriginOnRouteChange,
  type StorageLike,
} from "./browse-position";

function createMemoryStorage(options?: {
  failOnSetWhenSizeOver?: number;
}): StorageLike {
  const store = new Map<string, string>();

  return {
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      if (
        options?.failOnSetWhenSizeOver !== undefined &&
        value.length > options.failOnSetWhenSizeOver
      ) {
        throw new Error("QuotaExceededError");
      }
      store.set(key, value);
    },
  };
}

function makeAccount(id: number): PublicShopAccount {
  return {
    attributes: {},
    attributeValues: [],
    createdAt: "2026-01-01T00:00:00.000Z",
    description: "测试账号描述",
    gameKey: GAME_KEY.codm,
    id,
    images: ["https://example.com/a.jpg"],
    price: 999,
    serialNumber: `CODM-${id}`,
    status: ACCOUNT_STATUS.listed,
    title: `测试账号 ${id}`,
    updatedAt: "2026-01-01T00:00:00.000Z",
    xianyuUrl: "",
  };
}

describe("列表浏览位置缓存与返回追踪", () => {
  beforeEach(() => {
    __resetBrowsePositionForTest();
  });

  it("规范化列表 URL 参数顺序并正确生成返回文案", () => {
    expect(
      normalizeBrowseUrl("/collections/codm/?sort=price_asc&price=0-500"),
    ).toBe("/collections/codm?price=0-500&sort=price_asc");
    expect(normalizeBrowseUrl("/")).toBe("/");

    expect(isSupportedListPath("/")).toBe(true);
    expect(isSupportedListPath("/search?q=神话")).toBe(true);
    expect(isSupportedListPath("/collections/codm?price=0-500")).toBe(true);
    expect(isSupportedListPath("/accounts/codm/12")).toBe(false);
    expect(isAccountDetailPath("/accounts/codm/12")).toBe(true);
    expect(isAccountDetailPath("/collections/codm")).toBe(false);

    expect(getListReturnLabel("/")).toBe("返回首页");
    expect(getListReturnLabel("/search?q=神话")).toBe("返回搜索结果");
    expect(getListReturnLabel("/collections/all")).toBe("返回全部账号");
    expect(getListReturnLabel("/collections/codm?price=0-500")).toBe(
      "返回 CODM 列表",
    );
  });

  it("按 LRU 限制快照数量并在超过 15 分钟有效期后失效", () => {
    const storage = createMemoryStorage();
    const baseTime = 1_000_000;

    for (let index = 1; index <= MAX_BROWSE_SNAPSHOTS + 2; index += 1) {
      saveBrowseSnapshot(
        {
          anchorCardId: getAccountCardId(GAME_KEY.codm, index),
          catalog: {
            accounts: [makeAccount(index)],
            page: 2,
            total: 24,
            totalPages: 2,
          },
          scrollY: index * 200,
          url: `/collections/codm?pageTag=${index}`,
          viewportWidth: 1280,
        },
        { now: baseTime + index * 1000, storage },
      );
    }

    expect(
      getBrowseSnapshot("/collections/codm?pageTag=1", {
        now: baseTime + 20_000,
        storage,
      }),
    ).toBeNull();
    expect(
      getBrowseSnapshot("/collections/codm?pageTag=2", {
        now: baseTime + 20_000,
        storage,
      }),
    ).toBeNull();

    const retained = getBrowseSnapshot("/collections/codm?pageTag=10", {
      now: baseTime + 20_000,
      storage,
    });
    expect(retained?.scrollY).toBe(2000);
    expect(retained?.catalog?.accounts).toHaveLength(1);

    const expired = getBrowseSnapshot("/collections/codm?pageTag=10", {
      now: baseTime + 10_000 + BROWSE_SNAPSHOT_TTL_MS + 1,
      storage,
    });
    expect(expired).toBeNull();
  });

  it("在 sessionStorage 触发配额异常时降级保存且不影响内存缓存", () => {
    const storage = createMemoryStorage({ failOnSetWhenSizeOver: 300 });
    const now = 2_000_000;

    saveBrowseSnapshot(
      {
        anchorCardId: getAccountCardId(GAME_KEY.codm, 101),
        catalog: {
          accounts: Array.from({ length: 20 }, (_, i) => makeAccount(i + 1)),
          page: 2,
          total: 40,
          totalPages: 4,
        },
        scrollY: 1640,
        url: "/collections/codm",
        viewportWidth: 390,
      },
      { now, storage },
    );

    const fromMemory = getBrowseSnapshot("/collections/codm", { now, storage });
    expect(fromMemory?.catalog?.accounts).toHaveLength(20);

    __resetBrowsePositionForTest();
    const fromStorageFallback = getBrowseSnapshot("/collections/codm", {
      now,
      storage,
    });
    expect(fromStorageFallback?.scrollY).toBe(1640);
    expect(fromStorageFallback?.anchorCardId).toBe("account-card-codm-101");
    expect(fromStorageFallback?.catalog).toBeUndefined();
  });

  it("仅在返回意图或历史后退加载时消费快照，刷新与正向进入不恢复", () => {
    const storage = createMemoryStorage();
    const now = 3_000_000;

    saveBrowseSnapshot(
      {
        anchorCardId: "account-card-codm-7",
        scrollY: 1200,
        url: "/collections/codm?sort=price_asc&price=0-500",
        viewportWidth: 1440,
      },
      { now, storage },
    );

    expect(
      consumeListRestoreSnapshot(
        "/collections/codm?price=0-500&sort=price_asc",
        {
          navigationType: "navigate",
          now,
          storage,
        },
      ),
    ).toBeNull();

    expect(
      consumeListRestoreSnapshot(
        "/collections/codm?price=0-500&sort=price_asc",
        {
          navigationType: "reload",
          now,
          storage,
        },
      ),
    ).toBeNull();

    armListRestore(
      "/collections/codm?price=0-500&sort=price_asc",
      "popstate",
      now,
    );
    const restored = consumeListRestoreSnapshot(
      "/collections/codm?sort=price_asc&price=0-500",
      { navigationType: "navigate", now: now + 500, storage },
    );
    expect(restored?.scrollY).toBe(1200);

    expect(
      consumeListRestoreSnapshot(
        "/collections/codm?price=0-500&sort=price_asc",
        {
          navigationType: "navigate",
          now: now + 600,
          storage,
        },
      ),
    ).toBeNull();

    armListRestore(
      "/collections/codm?price=0-500&sort=price_asc",
      "popstate",
      now,
    );
    expect(
      consumeListRestoreSnapshot(
        "/collections/codm?price=0-500&sort=price_asc",
        {
          navigationType: "navigate",
          now: now + RESTORE_INTENT_TTL_MS + 1,
          storage,
        },
      ),
    ).toBeNull();

    const hardBack = consumeListRestoreSnapshot(
      "/collections/codm?price=0-500&sort=price_asc",
      { navigationType: "back_forward", now: now + 1000, storage },
    );
    expect(hardBack?.scrollY).toBe(1200);

    expect(
      consumeListRestoreSnapshot(
        "/collections/codm?price=0-500&sort=price_asc",
        {
          navigationType: "back_forward",
          now: now + 1200,
          storage,
        },
      ),
    ).toBeNull();

    clearBrowseSnapshot("/collections/codm?price=0-500&sort=price_asc", {
      now: now + 1300,
      storage,
    });
    expect(
      getBrowseSnapshot("/collections/codm?price=0-500&sort=price_asc", {
        now: now + 1300,
        storage,
      }),
    ).toBeNull();
  });

  it("准确维护多跳详情页来源路径并在离开详情流或外部直达时清理", () => {
    const storage = createMemoryStorage();
    const now = 4_000_000;

    recordListToDetailTransition(
      "/collections/codm?price=501-1000",
      "/accounts/codm/101",
      { now, storage },
    );

    const hop1 = syncReturnOriginOnRouteChange("/accounts/codm/101", {
      now: now + 100,
      storage,
    });
    expect(hop1).toMatchObject({
      cursor: 1,
      label: "返回 CODM 列表",
      trail: ["/collections/codm?price=501-1000", "/accounts/codm/101"],
      url: "/collections/codm?price=501-1000",
    });

    const hop2 = syncReturnOriginOnRouteChange("/accounts/codm/205", {
      now: now + 200,
      storage,
    });
    expect(hop2?.cursor).toBe(2);
    expect(hop2?.trail).toEqual([
      "/collections/codm?price=501-1000",
      "/accounts/codm/101",
      "/accounts/codm/205",
    ]);

    const backToHop1 = syncReturnOriginOnRouteChange("/accounts/codm/101", {
      isPopState: true,
      now: now + 300,
      storage,
    });
    expect(backToHop1?.cursor).toBe(1);

    const forwardToHop2 = syncReturnOriginOnRouteChange("/accounts/codm/205", {
      isPopState: true,
      now: now + 400,
      storage,
    });
    expect(forwardToHop2?.cursor).toBe(2);

    const leftDetail = syncReturnOriginOnRouteChange("/collections/codm", {
      now: now + 500,
      storage,
    });
    expect(leftDetail).toBeNull();
    expect(getBrowseReturnOrigin({ now: now + 500, storage })).toBeNull();

    recordListToDetailTransition("/", "/accounts/codm/8", {
      now: now + 600,
      storage,
    });
    const directExternal = syncReturnOriginOnRouteChange("/accounts/codm/999", {
      isInitialHardNavigate: true,
      now: now + 700,
      storage,
    });
    expect(directExternal).toBeNull();
  });
});
