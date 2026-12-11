import { describe, expect, it, vi, afterEach } from "vitest";
import { ACCOUNT_STATUS, GAME_KEY, HOME_GAME_FILTER } from "@wuliuqi/types";
import type { PublicShopAccount } from "@wuliuqi/types";
import {
  clearListStateCacheForTests,
  getAccountListSnapshot,
  getHomeFeaturedSnapshot,
  setAccountListSnapshot,
  setHomeFeaturedSnapshot,
  updateAccountListScroll,
} from "./list-state-cache";

const sampleAccount: PublicShopAccount = {
  attributes: { mythic_skins: 5 },
  attributeValues: [],
  description: "测试账号描述",
  gameKey: GAME_KEY.codm,
  id: 101,
  images: ["https://example.com/1.png"],
  price: 1200,
  serialNumber: "CODM-101",
  status: ACCOUNT_STATUS.listed,
  title: "5神话测试号",
  updatedAt: "2026-12-11T00:00:00.000Z",
  xianyuUrl: "",
};

describe("list-state-cache", () => {
  afterEach(() => {
    clearListStateCacheForTests();
    vi.unstubAllGlobals();
  });

  it("在客户端缓存列表快照与滚动位置并在过期后失效", () => {
    vi.stubGlobal("window", {});
    const now = 1_000_000;

    setAccountListSnapshot(
      "codm|mythic=5-9",
      {
        accounts: [sampleAccount],
        page: 2,
        scrollY: 640,
        total: 24,
        totalPages: 2,
      },
      now,
    );

    updateAccountListScroll("codm|mythic=5-9", 980.4);

    const hit = getAccountListSnapshot("codm|mythic=5-9", now + 30_000);
    expect(hit).not.toBeNull();
    expect(hit?.accounts).toHaveLength(1);
    expect(hit?.page).toBe(2);
    expect(hit?.scrollY).toBe(980);

    const expired = getAccountListSnapshot(
      "codm|mythic=5-9",
      now + 6 * 60 * 1000,
    );
    expect(expired).toBeNull();
  });

  it("支持缓存首页精选 Tab 与商品列表", () => {
    vi.stubGlobal("window", {});
    const now = 2_000_000;

    setHomeFeaturedSnapshot(
      {
        accountsByGame: {
          [HOME_GAME_FILTER.codm]: [sampleAccount],
        },
        activeGame: HOME_GAME_FILTER.codm,
        scrollY: 420,
      },
      now,
    );

    const snapshot = getHomeFeaturedSnapshot(now + 10_000);
    expect(snapshot?.activeGame).toBe(HOME_GAME_FILTER.codm);
    expect(snapshot?.accountsByGame[HOME_GAME_FILTER.codm]).toHaveLength(1);
  });
});
