import {
  ACCOUNT_SORT,
  ACCOUNT_SORT_VALUES,
  SHOP_GAME_ATTRIBUTE_FILTERS,
} from "@wuliuqi/types";
import type {
  AccountSort,
  GameKey,
  ShopAttributeFilterConfig,
  ShopAttributeFilterOption,
} from "@wuliuqi/types";
import type { CollectionHandle } from "./config";
import { isGameKey } from "./config";

export interface ShopPriceRangeOption {
  label: string;
  max?: number;
  min?: number;
  value: string;
}

export const SHOP_PRICE_RANGES = [
  { label: "全部价格", value: "all" },
  { label: "¥0–500", min: 0, max: 500, value: "0-500" },
  { label: "¥501–1000", min: 501, max: 1000, value: "501-1000" },
  { label: "¥1001–2000", min: 1001, max: 2000, value: "1001-2000" },
  { label: "¥2001–5000", min: 2001, max: 5000, value: "2001-5000" },
  { label: "¥5000 以上", min: 5001, value: "5000+" },
] as const satisfies readonly ShopPriceRangeOption[];

export const SHOP_SORT_OPTIONS: readonly { label: string; value: AccountSort }[] = [
  { label: "最新上架", value: ACCOUNT_SORT.latest },
  { label: "价格从低到高", value: ACCOUNT_SORT.priceAsc },
  { label: "价格从高到低", value: ACCOUNT_SORT.priceDesc },
];

export type ShopPriceRangeValue = (typeof SHOP_PRICE_RANGES)[number]["value"];
export type ShopAttributeSelections = Record<string, string>;

export interface CollectionFilterState {
  attributeSelections: ShopAttributeSelections;
  keyword: string;
  maxPrice?: number;
  minPrice?: number;
  priceRange: ShopPriceRangeValue;
  sort: AccountSort;
}

export interface ActiveFilterBadge {
  id: string;
  label: string;
  nextState: CollectionFilterState;
}

type SearchParamValue = string | string[] | undefined;
export type ShopSearchParams = Record<string, SearchParamValue>;

function firstParam(value: SearchParamValue): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function validSort(value: string | undefined): AccountSort {
  return ACCOUNT_SORT_VALUES.some((sort) => sort === value)
    ? (value as AccountSort)
    : ACCOUNT_SORT.latest;
}

function validPriceRange(value: string | undefined): ShopPriceRangeValue {
  return SHOP_PRICE_RANGES.some((range) => range.value === value)
    ? (value as ShopPriceRangeValue)
    : "all";
}

function parseNonNegativeInt(value: string | undefined): number | undefined {
  if (!value) {
    return undefined;
  }

  const trimmed = value.trim();

  if (!trimmed || !/^\d+(\.\d+)?$/.test(trimmed)) {
    return undefined;
  }

  const parsed = Number(trimmed);

  if (!Number.isFinite(parsed) || parsed < 0) {
    return undefined;
  }

  return Math.floor(parsed);
}

export function getAttributeFilterConfigs(
  handle: CollectionHandle,
): readonly ShopAttributeFilterConfig[] {
  return isGameKey(handle) ? SHOP_GAME_ATTRIBUTE_FILTERS[handle] : [];
}

export function parseCollectionFilterState(
  searchParams: ShopSearchParams,
  handle: CollectionHandle,
): CollectionFilterState {
  const configs = getAttributeFilterConfigs(handle);
  const attributeSelections = Object.fromEntries(
    configs.map((config) => {
      const rawValue = firstParam(searchParams[config.urlKey]);
      const value =
        rawValue && config.options.some((option) => option.value === rawValue)
          ? rawValue
          : "all";

      return [config.urlKey, value];
    }),
  );

  const rawMin = parseNonNegativeInt(firstParam(searchParams.min));
  const rawMax = parseNonNegativeInt(firstParam(searchParams.max));
  const hasCustomPrice = rawMin !== undefined || rawMax !== undefined;

  let minPrice = rawMin;
  let maxPrice = rawMax;

  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    [minPrice, maxPrice] = [maxPrice, minPrice];
  }

  const priceRange = hasCustomPrice
    ? "all"
    : validPriceRange(firstParam(searchParams.price));

  return {
    attributeSelections,
    keyword: firstParam(searchParams.q)?.trim() ?? "",
    ...(minPrice !== undefined ? { minPrice } : {}),
    ...(maxPrice !== undefined ? { maxPrice } : {}),
    priceRange,
    sort: validSort(firstParam(searchParams.sort)),
  };
}

export function priceRangeOption(
  value: ShopPriceRangeValue,
): ShopPriceRangeOption | undefined {
  return SHOP_PRICE_RANGES.find((range) => range.value === value);
}

export function attributeRangeOption(
  gameKey: GameKey,
  urlKey: string,
  value: string,
): ShopAttributeFilterOption | undefined {
  return SHOP_GAME_ATTRIBUTE_FILTERS[gameKey]
    .find((config) => config.urlKey === urlKey)
    ?.options.find((option) => option.value === value);
}

export function resolveEffectivePriceBounds(state: CollectionFilterState): {
  max?: number;
  min?: number;
} {
  if (state.minPrice !== undefined || state.maxPrice !== undefined) {
    return {
      ...(state.minPrice !== undefined ? { min: state.minPrice } : {}),
      ...(state.maxPrice !== undefined ? { max: state.maxPrice } : {}),
    };
  }

  const preset = priceRangeOption(state.priceRange);

  return {
    ...(preset?.min !== undefined ? { min: preset.min } : {}),
    ...(preset?.max !== undefined ? { max: preset.max } : {}),
  };
}

export function collectionFilterSearchParams(
  state: CollectionFilterState,
  handle: CollectionHandle,
): URLSearchParams {
  const params = new URLSearchParams();
  const keyword = state.keyword.trim();

  if (keyword) {
    params.set("q", keyword);
  }

  if (state.minPrice !== undefined || state.maxPrice !== undefined) {
    if (state.minPrice !== undefined) {
      params.set("min", String(state.minPrice));
    }

    if (state.maxPrice !== undefined) {
      params.set("max", String(state.maxPrice));
    }
  } else if (state.priceRange !== "all") {
    params.set("price", state.priceRange);
  }

  if (state.sort !== ACCOUNT_SORT.latest) {
    params.set("sort", state.sort);
  }

  for (const config of getAttributeFilterConfigs(handle)) {
    const value = state.attributeSelections[config.urlKey];

    if (value && value !== "all") {
      params.set(config.urlKey, value);
    }
  }

  return params;
}

export function buildCollectionHref(
  handle: CollectionHandle,
  state?: Partial<CollectionFilterState>,
): string {
  const pathname = `/collections/${handle}`;

  if (!state) {
    return pathname;
  }

  const fullState: CollectionFilterState = {
    attributeSelections: state.attributeSelections ?? {},
    keyword: state.keyword ?? "",
    ...(state.minPrice !== undefined ? { minPrice: state.minPrice } : {}),
    ...(state.maxPrice !== undefined ? { maxPrice: state.maxPrice } : {}),
    priceRange: state.priceRange ?? "all",
    sort: state.sort ?? ACCOUNT_SORT.latest,
  };
  const query = collectionFilterSearchParams(fullState, handle).toString();

  return query ? `${pathname}?${query}` : pathname;
}

export function buildAccountHref(gameKey: GameKey, id: number): string {
  return `/accounts/${gameKey}/${id}`;
}

export function buildSearchHref(
  keyword: string,
  state?: Partial<CollectionFilterState>,
): string {
  const params = new URLSearchParams();
  const trimmed = keyword.trim();

  if (trimmed) {
    params.set("q", trimmed);
  }

  if (state) {
    const extra = collectionFilterSearchParams(
      {
        attributeSelections: {},
        keyword: "",
        ...(state.minPrice !== undefined ? { minPrice: state.minPrice } : {}),
        ...(state.maxPrice !== undefined ? { maxPrice: state.maxPrice } : {}),
        priceRange: state.priceRange ?? "all",
        sort: state.sort ?? ACCOUNT_SORT.latest,
      },
      "all",
    );

    for (const [key, value] of extra.entries()) {
      params.set(key, value);
    }
  }

  const query = params.toString();

  return query ? `/search?${query}` : "/search";
}

export function getActiveFilterBadges(
  state: CollectionFilterState,
  handle: CollectionHandle,
): ActiveFilterBadge[] {
  const badges: ActiveFilterBadge[] = [];

  if (state.minPrice !== undefined || state.maxPrice !== undefined) {
    const label =
      state.minPrice !== undefined && state.maxPrice !== undefined
        ? `¥${state.minPrice}–${state.maxPrice}`
        : state.minPrice !== undefined
          ? `¥${state.minPrice} 以上`
          : `¥${state.maxPrice} 以下`;

    badges.push({
      id: "custom-price",
      label,
      nextState: {
        ...state,
        minPrice: undefined,
        maxPrice: undefined,
      },
    });
  } else if (state.priceRange !== "all") {
    const option = priceRangeOption(state.priceRange);

    if (option) {
      badges.push({
        id: `price-${option.value}`,
        label: option.label,
        nextState: {
          ...state,
          priceRange: "all",
        },
      });
    }
  }

  for (const config of getAttributeFilterConfigs(handle)) {
    const value = state.attributeSelections[config.urlKey];

    if (!value || value === "all") {
      continue;
    }

    const option = config.options.find((item) => item.value === value);

    if (option) {
      badges.push({
        id: `${config.urlKey}-${value}`,
        label: option.label,
        nextState: {
          ...state,
          attributeSelections: {
            ...state.attributeSelections,
            [config.urlKey]: "all",
          },
        },
      });
    }
  }

  return badges;
}

export function countActiveFilters(
  state: CollectionFilterState,
  handle: CollectionHandle,
): number {
  return getActiveFilterBadges(state, handle).length;
}

export function clearCollectionFilters(
  state: CollectionFilterState,
  handle: CollectionHandle,
): CollectionFilterState {
  const attributeSelections = Object.fromEntries(
    getAttributeFilterConfigs(handle).map((config) => [config.urlKey, "all"]),
  );

  return {
    attributeSelections,
    keyword: state.keyword,
    priceRange: "all",
    sort: state.sort,
  };
}
