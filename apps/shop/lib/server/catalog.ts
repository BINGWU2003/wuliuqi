import {
  getCarouselByName,
  getShopAccountById,
  listShopAccounts,
} from "@wuliuqi/domain";
import {
  ACCOUNT_SORT,
  ACCOUNT_STATUS,
  GAME_KEY,
  SHOP_GAME_ATTRIBUTE_FILTERS,
} from "@wuliuqi/types";
import type { CarouselItem, GameKey, PublicShopAccount } from "@wuliuqi/types";
import type { AccountListQuery } from "@wuliuqi/validators";
import type { CollectionHandle } from "@/lib/config";
import { SHOP_CONFIG } from "@/lib/config";
import {
  attributeRangeOption,
  resolveEffectivePriceBounds,
  type CollectionFilterState,
} from "@/lib/shop-filters";

export interface CatalogPageResult {
  list: PublicShopAccount[];
  pagination: {
    limit: number;
    page: number;
    total: number;
    totalPages: number;
  };
}

function buildSingleGameQuery(
  gameKey: GameKey,
  filters: CollectionFilterState,
  page: number,
  limit: number,
): AccountListQuery {
  const { min, max } = resolveEffectivePriceBounds(filters);
  const query: AccountListQuery = {
    game_key: gameKey,
    keyword: filters.keyword.trim() || undefined,
    limit,
    page,
    sort: filters.sort,
    status: ACCOUNT_STATUS.listed,
  };

  if (min !== undefined) {
    query.min_price = min;
  }

  if (max !== undefined) {
    query.max_price = max;
  }

  for (const config of SHOP_GAME_ATTRIBUTE_FILTERS[gameKey]) {
    const selected = filters.attributeSelections[config.urlKey] ?? "all";
    const option = attributeRangeOption(gameKey, config.urlKey, selected);

    if (option?.min !== undefined) {
      query[config.minQueryKey] = option.min;
    }

    if (option?.max !== undefined) {
      query[config.maxQueryKey] = option.max;
    }
  }

  return query;
}

export async function listCollectionAccounts({
  filters,
  handle,
  limit = SHOP_CONFIG.defaultPageSize,
  page = 1,
}: {
  filters: CollectionFilterState;
  handle: CollectionHandle;
  limit?: number;
  page?: number;
}): Promise<CatalogPageResult> {
  const safePage = Math.max(1, Math.floor(page));
  const safeLimit = Math.min(48, Math.max(1, Math.floor(limit)));

  return listShopAccounts(
    buildSingleGameQuery(
      handle === "all" ? GAME_KEY.codm : handle,
      filters,
      safePage,
      safeLimit,
    ),
  );
}

export async function getFeaturedAccounts(
  limit = SHOP_CONFIG.homeFeaturedLimit,
): Promise<{ list: PublicShopAccount[]; total: number }> {
  const result = await listCollectionAccounts({
    filters: {
      attributeSelections: {},
      keyword: "",
      priceRange: "all",
      sort: ACCOUNT_SORT.latest,
    },
    handle: "all",
    limit,
    page: 1,
  });

  return {
    list: result.list,
    total: result.pagination.total,
  };
}

export async function getGameAccountCounts(): Promise<Record<GameKey, number>> {
  const result = await listShopAccounts({
    game_key: GAME_KEY.codm,
    keyword: undefined,
    limit: 1,
    page: 1,
    sort: ACCOUNT_SORT.latest,
    status: ACCOUNT_STATUS.listed,
  });
  return { [GAME_KEY.codm]: result.pagination.total };
}

export async function getHomeCarouselItems(): Promise<CarouselItem[]> {
  try {
    const carousel = await getCarouselByName("home_ads");
    return carousel?.items ?? [];
  } catch (error) {
    console.error("获取首页轮播图失败:", error);
    return [];
  }
}

export async function getPublicAccountById(
  gameKey: GameKey,
  id: number,
): Promise<PublicShopAccount | null> {
  if (!Number.isSafeInteger(id) || id < 1) {
    return null;
  }

  const account = await getShopAccountById(id, gameKey);

  if (!account) {
    return null;
  }

  const { email, ...publicAccount } = account;
  void email;

  return publicAccount;
}

export async function getRelatedAccounts(
  gameKey: GameKey,
  excludeId: number,
  limit = 4,
): Promise<PublicShopAccount[]> {
  const result = await listShopAccounts({
    game_key: gameKey,
    keyword: undefined,
    limit: limit + 1,
    page: 1,
    sort: ACCOUNT_SORT.latest,
    status: ACCOUNT_STATUS.listed,
  });

  return result.list
    .filter((account) => account.id !== excludeId)
    .slice(0, limit);
}

export async function getSitemapAccounts(): Promise<
  Array<{ gameKey: GameKey; id: number; updatedAt?: string }>
> {
  try {
    const result = await listShopAccounts({
      game_key: GAME_KEY.codm,
      keyword: undefined,
      limit: 200,
      page: 1,
      sort: ACCOUNT_SORT.latest,
      status: ACCOUNT_STATUS.listed,
    });
    return result.list.map((account) => ({
      gameKey: account.gameKey,
      id: account.id,
      updatedAt: account.updatedAt,
    }));
  } catch {
    return [];
  }
}
