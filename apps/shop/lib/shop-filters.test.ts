import { describe, expect, it } from "vitest";
import { ACCOUNT_SORT, GAME_KEY } from "@wuliuqi/types";
import {
  buildAccountHref,
  buildCollectionHref,
  buildSearchHref,
  collectionFilterSearchParams,
  countActiveFilters,
  getActiveFilterBadges,
  parseCollectionFilterState,
  resolveEffectivePriceBounds,
} from "./shop-filters";

describe("商城筛选与路由工具", () => {
  it("换词搜索沿用预算和排序，不保留旧关键词", () => {
    const previous = parseCollectionFilterState(
      { q: "CODM", min: "0", max: "5000", sort: ACCOUNT_SORT.priceAsc },
      "all",
    );
    const href = buildSearchHref(" CODM-218 ", previous);
    const params = new URL(href, "https://example.com").searchParams;
    expect(params.getAll("q")).toEqual(["CODM-218"]);
    expect(
      parseCollectionFilterState(Object.fromEntries(params), "all"),
    ).toEqual({ ...previous, keyword: "CODM-218" });
  });

  it("解析全站通用筛选并忽略无效排序", () => {
    expect(
      parseCollectionFilterState(
        {
          price: "1001-2000",
          sort: "invalid",
        },
        "all",
      ),
    ).toEqual({
      attributeSelections: {},
      keyword: "",
      priceRange: "1001-2000",
      sort: ACCOUNT_SORT.latest,
    });
  });

  it("支持自定义最低和最高价格并在颠倒时自动纠正", () => {
    const state = parseCollectionFilterState(
      {
        max: "500",
        min: "1500",
        price: "0-500",
      },
      GAME_KEY.codm,
    );

    expect(state.minPrice).toBe(500);
    expect(state.maxPrice).toBe(1500);
    expect(state.priceRange).toBe("all");
    expect(resolveEffectivePriceBounds(state)).toEqual({
      min: 500,
      max: 1500,
    });
  });

  it("只解析当前游戏公开允许的专属属性筛选", () => {
    expect(
      parseCollectionFilterState(
        {
          legendary: "30-49",
          mythic: "10-19",
          rank: "legendary_war_god",
        },
        GAME_KEY.codm,
      ),
    ).toMatchObject({
      attributeSelections: {
        legendary: "30-49",
        mythic: "10-19",
      },
    });

    expect(
      parseCollectionFilterState(
        { legendary: "30-49", mythic: "10-19" },
        GAME_KEY.sanguosha,
      ).attributeSelections,
    ).toEqual({});
  });

  it("生成可移除的已选筛选标签并统计数量", () => {
    const state = parseCollectionFilterState(
      {
        mythic: "20+",
        price: "2001-5000",
      },
      GAME_KEY.codm,
    );

    const badges = getActiveFilterBadges(state, GAME_KEY.codm);

    expect(countActiveFilters(state, GAME_KEY.codm)).toBe(2);
    expect(badges.map((badge) => badge.label)).toEqual([
      "¥2001–5000",
      "20 个以上神话",
    ]);
    expect(badges[0]?.nextState.priceRange).toBe("all");
    expect(badges[1]?.nextState.attributeSelections.mythic).toBe("all");
  });

  it("只序列化非默认列表筛选并构造语义化路由", () => {
    const query = collectionFilterSearchParams(
      {
        attributeSelections: {
          legendary: "all",
          mythic: "20+",
        },
        keyword: "CODM-21",
        priceRange: "all",
        sort: ACCOUNT_SORT.latest,
      },
      GAME_KEY.codm,
    ).toString();

    expect(query).toBe("q=CODM-21&mythic=20%2B");
    expect(
      buildCollectionHref(GAME_KEY.codm, {
        priceRange: "2001-5000",
        sort: ACCOUNT_SORT.priceAsc,
      }),
    ).toBe("/collections/codm?price=2001-5000&sort=price_asc");
    expect(buildAccountHref(GAME_KEY.sanguosha, 42)).toBe(
      "/accounts/sanguosha/42",
    );
    expect(buildSearchHref("神话")).toBe("/search?q=%E7%A5%9E%E8%AF%9D");
  });
});
