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
import type {
  AccountSort,
  CarouselItem,
  GameKey,
  PublicShopAccount,
} from "@wuliuqi/types";
import type { AccountListQuery } from "@wuliuqi/validators";
import type { CollectionHandle } from "@/lib/config";
import { isGameKey, SHOP_CONFIG } from "@/lib/config";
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

const ALL_GAMES: readonly GameKey[] = [GAME_KEY.codm, GAME_KEY.sanguosha];
const GAME_ORDER: Record<GameKey, number> = {
  [GAME_KEY.codm]: 0,
  [GAME_KEY.sanguosha]: 1,
};

function compareAccounts(
  first: PublicShopAccount,
  second: PublicShopAccount,
  sort: AccountSort,
): number {
  if (sort === ACCOUNT_SORT.priceAsc || sort === ACCOUNT_SORT.priceDesc) {
    const priceDelta =
      sort === ACCOUNT_SORT.priceAsc
        ? first.price - second.price
        : second.price - first.price;

    if (priceDelta !== 0) {
      return priceDelta;
    }
  }

  const firstTime = Date.parse(first.updatedAt ?? first.createdAt ?? "") || 0;
  const secondTime = Date.parse(second.updatedAt ?? second.createdAt ?? "") || 0;

  if (secondTime !== firstTime) {
    return secondTime - firstTime;
  }

  const gameDelta = GAME_ORDER[first.gameKey] - GAME_ORDER[second.gameKey];

  if (gameDelta !== 0) {
    return gameDelta;
  }

  return second.id - first.id;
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

  if (isGameKey(handle)) {
    const result = await listShopAccounts(
      buildSingleGameQuery(handle, filters, safePage, safeLimit),
    );

    return {
      list: result.list,
      pagination: result.pagination,
    };
  }

  const fetchLimit = safePage * safeLimit;
  const results = await Promise.all(
    ALL_GAMES.map((gameKey) =>
      listShopAccounts(buildSingleGameQuery(gameKey, filters, 1, fetchLimit)),
    ),
  );

  const total = results.reduce((sum, item) => sum + item.pagination.total, 0);
  const merged = results
    .flatMap((item) => item.list)
    .sort((first, second) => compareAccounts(first, second, filters.sort));
  const start = (safePage - 1) * safeLimit;

  return {
    list: merged.slice(start, start + safeLimit),
    pagination: {
      limit: safeLimit,
      page: safePage,
      total,
      totalPages: Math.ceil(total / safeLimit),
    },
  };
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
  const results = await Promise.all(
    ALL_GAMES.map((gameKey) =>
      listShopAccounts({
        game_key: gameKey,
        keyword: undefined,
        limit: 1,
        page: 1,
        sort: ACCOUNT_SORT.latest,
        status: ACCOUNT_STATUS.listed,
      }),
    ),
  );

  return {
    [GAME_KEY.codm]: results[0]?.pagination.total ?? 0,
    [GAME_KEY.sanguosha]: results[1]?.pagination.total ?? 0,
  };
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
    const results = await Promise.all(
      ALL_GAMES.map((gameKey) =>
        listShopAccounts({
          game_key: gameKey,
          keyword: undefined,
          limit: 200,
          page: 1,
          sort: ACCOUNT_SORT.latest,
          status: ACCOUNT_STATUS.listed,
        }),
      ),
    );

    return results.flatMap((result) =>
      result.list.map((account) => ({
        gameKey: account.gameKey,
        id: account.id,
        updatedAt: account.updatedAt,
      })),
    );
  } catch {
    return [];
  }
}
