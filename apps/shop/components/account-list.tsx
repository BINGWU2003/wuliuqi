"use client";

import {
  ACCOUNT_SORT,
  DEFAULT_GAME_KEY,
  SHOP_GAME_ATTRIBUTE_FILTERS,
} from "@wuliuqi/types";
import type {
  AccountSort,
  GameKey,
  PublicShopAccount,
  ShopAttributeFilterConfig,
} from "@wuliuqi/types";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@wuliuqi/ui/components/select";
import { Skeleton } from "@wuliuqi/ui/components/skeleton";
import { toast } from "@wuliuqi/ui/components/sonner";
import { Spinner } from "@wuliuqi/ui/components/spinner";
import { cn } from "@wuliuqi/ui/lib/utils";
import {
  LayoutGrid,
  List,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ProductCard, ProductListRow } from "@/components/product-card";
import {
  ScrapsBadge,
  ScrapsButton,
  ScrapsCallout,
  ScrapsChip,
  ScrapsHotkey,
  ScrapsSegmentedControl,
} from "@/components/scraps-primitives";
import { fetchAccounts } from "@/lib/client-api";
import {
  accountListSearchParams,
  attributeRangeOption,
  priceRangeOption,
  SHOP_PRICE_RANGES,
} from "@/lib/shop-filters";
import type {
  AccountListFilterState,
  ShopAttributeSelections,
  ShopPriceRangeValue,
} from "@/lib/shop-filters";
import { useAccountViewMode, type AccountViewMode } from "@/lib/view-mode";

const PAGE_SIZE = 12;

const sortOptions = [
  { label: "最新上架", value: ACCOUNT_SORT.latest },
  { label: "价格从低到高", value: ACCOUNT_SORT.priceAsc },
  { label: "价格从高到低", value: ACCOUNT_SORT.priceDesc },
] as const;

const viewModeOptions: ReadonlyArray<{
  icon: React.ReactNode;
  label: string;
  value: AccountViewMode;
}> = [
  { icon: <LayoutGrid size={13} />, label: "网格", value: "grid" },
  { icon: <List size={13} />, label: "列表", value: "list" },
];

type SortValue = AccountSort;
type LoadingMode =
  | "initial"
  | "replace"
  | "append"
  | "search"
  | "reset"
  | "filter"
  | "retry";
type ReplaceLoadingMode = Exclude<LoadingMode, "append" | "retry">;
type FailedLoad = {
  page: number;
  replace: boolean;
};

type AccountListProps = {
  compactHeader?: boolean;
  eyebrow?: string;
  gameKey?: GameKey;
  heading?: string;
  initialFilters: AccountListFilterState;
};

export function AccountList({
  compactHeader = false,
  eyebrow = "CODM Marketplace",
  gameKey = DEFAULT_GAME_KEY,
  heading = "精选账号",
  initialFilters,
}: AccountListProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [viewMode, setViewMode] = useAccountViewMode();
  const attributeFilterConfigs = SHOP_GAME_ATTRIBUTE_FILTERS[gameKey];

  const priceRange = initialFilters.priceRange;
  const attributeSelections = initialFilters.attributeSelections;
  const sort = initialFilters.sort;
  const keyword = initialFilters.keyword;

  const [searchValue, setSearchValue] = useState(initialFilters.keyword);
  const [searchFocused, setSearchFocused] = useState(false);
  const [accounts, setAccounts] = useState<PublicShopAccount[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMode, setLoadingMode] = useState<LoadingMode | null>("initial");
  const [error, setError] = useState("");

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const loadingRef = useRef(false);
  const loadingModeRef = useRef<LoadingMode | null>("initial");
  const pageRef = useRef(1);
  const totalPagesRef = useRef(0);
  const errorRef = useRef("");
  const requestIdRef = useRef(0);
  const requestControllerRef = useRef<AbortController | null>(null);
  const nextReplaceModeRef = useRef<ReplaceLoadingMode>("initial");
  const failedLoadRef = useRef<FailedLoad | null>(null);

  useEffect(() => {
    setSearchValue(initialFilters.keyword);
  }, [initialFilters.keyword]);

  // Global "/" shortcut to focus keyword search when not editing text or in dialog
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.key !== "/" ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey
      ) {
        return;
      }

      const activeEl = document.activeElement;
      if (
        activeEl instanceof HTMLInputElement ||
        activeEl instanceof HTMLTextAreaElement ||
        activeEl instanceof HTMLSelectElement ||
        (activeEl instanceof HTMLElement && activeEl.isContentEditable)
      ) {
        return;
      }

      if (document.querySelector('[role="dialog"]')) {
        return;
      }

      event.preventDefault();
      searchInputRef.current?.focus();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const loadPage = useCallback(
    async (nextPage: number, mode: LoadingMode, replace: boolean) => {
      const requestId = ++requestIdRef.current;
      const controller = new AbortController();
      const range = priceRangeOption(priceRange);
      const params = new URLSearchParams({
        page: String(nextPage),
        limit: String(PAGE_SIZE),
        sort,
        status: "1",
        game_key: gameKey,
      });

      if (keyword.trim()) {
        params.set("keyword", keyword.trim());
      }

      if (range?.min !== undefined) {
        params.set("min_price", String(range.min));
      }

      if (range?.max !== undefined) {
        params.set("max_price", String(range.max));
      }

      for (const config of attributeFilterConfigs) {
        const option = attributeRangeOption(
          gameKey,
          config.urlKey,
          attributeSelections[config.urlKey] ?? "all",
        );

        if (option?.min !== undefined) {
          params.set(config.minQueryKey, String(option.min));
        }

        if (option?.max !== undefined) {
          params.set(config.maxQueryKey, String(option.max));
        }
      }

      requestControllerRef.current?.abort();
      requestControllerRef.current = controller;
      loadingRef.current = true;
      loadingModeRef.current = mode;
      errorRef.current = "";
      setLoading(true);
      setLoadingMode(mode);

      if (mode !== "retry") {
        setError("");
      }

      try {
        const result = await fetchAccounts(params, {
          signal: controller.signal,
        });

        if (requestId !== requestIdRef.current) {
          return;
        }

        failedLoadRef.current = null;
        setError("");
        setAccounts((current) =>
          replace ? result.list : [...current, ...result.list],
        );
        setPage(result.pagination.page);
        pageRef.current = result.pagination.page;
        setTotal(result.pagination.total);
        setTotalPages(result.pagination.totalPages);
        totalPagesRef.current = result.pagination.totalPages;
      } catch (fetchError) {
        if (
          controller.signal.aborted ||
          requestId !== requestIdRef.current ||
          isAbortError(fetchError)
        ) {
          return;
        }

        const message =
          fetchError instanceof Error ? fetchError.message : "加载失败";
        failedLoadRef.current = { page: nextPage, replace };
        errorRef.current = message;
        setError(message);
        toast.error(message);
      } finally {
        if (requestId === requestIdRef.current) {
          requestControllerRef.current = null;
          loadingRef.current = false;
          loadingModeRef.current = null;
          setLoading(false);
          setLoadingMode(null);
        }
      }
    },
    [
      attributeFilterConfigs,
      attributeSelections,
      gameKey,
      keyword,
      priceRange,
      sort,
    ],
  );

  useEffect(() => {
    const mode = nextReplaceModeRef.current;

    nextReplaceModeRef.current = "replace";
    void loadPage(1, mode, true);
  }, [loadPage]);

  useEffect(() => {
    return () => {
      requestIdRef.current += 1;
      requestControllerRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    pageRef.current = page;
    totalPagesRef.current = totalPages;
    loadingRef.current = loading;
    loadingModeRef.current = loadingMode;
    errorRef.current = error;
  }, [error, loading, loadingMode, page, totalPages]);

  useEffect(() => {
    const node = loadMoreRef.current;

    if (!node) {
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting || loadingRef.current || errorRef.current) {
          return;
        }

        if (pageRef.current < totalPagesRef.current) {
          void loadPage(pageRef.current + 1, "append", false);
        }
      },
      { rootMargin: "480px 0px" },
    );

    observer.observe(node);

    return () => observer.disconnect();
  }, [loadPage]);

  function replaceFilterUrl(nextFilters: AccountListFilterState) {
    const query = accountListSearchParams(nextFilters, gameKey).toString();

    router.replace(query ? `${pathname}?${query}` : pathname, {
      scroll: false,
    });
  }

  function applyImmediateUpdate(
    next: Partial<AccountListFilterState>,
    mode: ReplaceLoadingMode = "filter",
  ) {
    nextReplaceModeRef.current = mode;
    replaceFilterUrl({
      attributeSelections: next.attributeSelections ?? attributeSelections,
      keyword: next.keyword ?? keyword,
      priceRange: next.priceRange ?? priceRange,
      sort: next.sort ?? sort,
    });
  }

  function handleSearchSubmit() {
    const nextKeyword = searchValue.trim();

    if (nextKeyword === keyword) {
      void loadPage(1, "search", true);
      return;
    }

    applyImmediateUpdate({ keyword: nextKeyword }, "search");
  }

  function handleClearSearchInput() {
    setSearchValue("");
    if (keyword) {
      applyImmediateUpdate({ keyword: "" }, "search");
    }
    searchInputRef.current?.focus();
  }

  function clearFilters() {
    setSearchValue("");
    const emptyAttributeSelections = Object.fromEntries(
      attributeFilterConfigs.map((config) => [config.urlKey, "all"]),
    );

    if (
      priceRange === "all" &&
      sameAttributeSelections(
        attributeSelections,
        emptyAttributeSelections,
        attributeFilterConfigs,
      ) &&
      sort === ACCOUNT_SORT.latest &&
      keyword === ""
    ) {
      void loadPage(1, "reset", true);
      return;
    }

    nextReplaceModeRef.current = "reset";
    replaceFilterUrl({
      attributeSelections: emptyAttributeSelections,
      keyword: "",
      priceRange: "all",
      sort: ACCOUNT_SORT.latest,
    });
  }

  function retryLastLoad() {
    if (loadingRef.current) {
      return;
    }

    const failedLoad = failedLoadRef.current ?? { page: 1, replace: true };

    void loadPage(failedLoad.page, "retry", failedLoad.replace);
  }

  const isRetryLoading = loading && loadingMode === "retry";
  const isSkeletonLoading = loading && accounts.length === 0 && !error;
  const isRefreshing = loading && accounts.length > 0 && loadingMode !== "append";

  // Build Active Filter Chips
  const activeChips: Array<{
    key: string;
    label: string;
    onRemove: () => void;
    value: string;
  }> = [];

  if (keyword) {
    activeChips.push({
      key: "keyword",
      label: "关键词",
      value: keyword,
      onRemove: () => {
        setSearchValue("");
        applyImmediateUpdate({ keyword: "" }, "search");
      },
    });
  }

  if (priceRange !== "all") {
    activeChips.push({
      key: "price",
      label: "价格",
      value: priceRangeOption(priceRange)?.label ?? priceRange,
      onRemove: () => applyImmediateUpdate({ priceRange: "all" }),
    });
  }

  if (sort !== ACCOUNT_SORT.latest) {
    activeChips.push({
      key: "sort",
      label: "排序",
      value: sortOptions.find((o) => o.value === sort)?.label ?? sort,
      onRemove: () => applyImmediateUpdate({ sort: ACCOUNT_SORT.latest }),
    });
  }

  for (const config of attributeFilterConfigs) {
    const selected = attributeSelections[config.urlKey] ?? "all";
    if (selected !== "all") {
      const optionLabel =
        config.options.find((o) => o.value === selected)?.label ?? selected;
      activeChips.push({
        key: `attr-${config.urlKey}`,
        label: config.label,
        value: optionLabel,
        onRemove: () =>
          applyImmediateUpdate({
            attributeSelections: {
              ...attributeSelections,
              [config.urlKey]: "all",
            },
          }),
      });
    }
  }

  return (
    <section className="flex w-full flex-col gap-3">
      {/* Header Row */}
      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-3",
          compactHeader ? "pt-0" : "pt-1",
        )}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            <Sparkles className="text-primary" size={12} />
            {eyebrow}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              {heading}
            </h1>
            <ScrapsBadge mono tone="accent">
              {total} 个账号
            </ScrapsBadge>
            {isRefreshing ? (
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <Spinner className="size-3.5" />
                筛选更新中
              </span>
            ) : null}
          </div>
        </div>

        <ScrapsSegmentedControl
          ariaLabel="账号列表视图"
          className="hidden md:inline-flex"
          options={viewModeOptions}
          value={viewMode}
          onChange={setViewMode}
        />
      </div>

      {/* Sentry Query / Facet Filter Panel */}
      <div className="scraps-panel space-y-2.5 rounded-md p-2.5">
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-12">
          {/* Keyword Debossed Search Input */}
          <form
            className="col-span-2 flex gap-1.5 lg:col-span-4"
            onSubmit={(event) => {
              event.preventDefault();
              handleSearchSubmit();
            }}
          >
            <div className="scraps-debossed relative flex h-9 flex-1 items-center rounded-md">
              <Search
                className="pointer-events-none ml-2.5 shrink-0 text-muted-foreground"
                size={14}
              />
              <input
                ref={searchInputRef}
                aria-label="搜索编号或标题"
                className="h-full min-w-0 flex-1 bg-transparent px-2 text-xs text-foreground outline-none placeholder:text-muted-foreground"
                placeholder="搜索编号、标题关键词..."
                type="text"
                value={searchValue}
                onBlur={() => setSearchFocused(false)}
                onChange={(event) => setSearchValue(event.target.value)}
                onFocus={() => setSearchFocused(true)}
              />
              {searchValue ? (
                <button
                  aria-label="清空搜索关键词"
                  className="mr-1.5 grid size-5 shrink-0 cursor-pointer place-items-center rounded-[4px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  title="清空"
                  type="button"
                  onClick={handleClearSearchInput}
                >
                  <X size={12} />
                </button>
              ) : !searchFocused ? (
                <ScrapsHotkey className="mr-2 hidden sm:inline-flex">
                  /
                </ScrapsHotkey>
              ) : null}
            </div>
            <ScrapsButton
              className="h-9 px-3"
              size="sm"
              title="按关键词搜索账号"
              type="submit"
              variant="primary"
            >
              <Search size={13} />
              <span>搜索</span>
            </ScrapsButton>
          </form>

          {/* Instant Select Facets */}
          <div className="lg:col-span-2">
            <Select
              value={priceRange}
              onValueChange={(value) =>
                applyImmediateUpdate({
                  priceRange: value as ShopPriceRangeValue,
                })
              }
            >
              <SelectTrigger
                aria-label="价格区间"
                className="scraps-debossed h-9 rounded-md text-xs font-medium"
                title="选择价格区间"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SHOP_PRICE_RANGES.map((range) => (
                  <SelectItem key={range.value} value={range.value}>
                    {range.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="lg:col-span-2">
            <Select
              value={sort}
              onValueChange={(value) =>
                applyImmediateUpdate({ sort: value as SortValue })
              }
            >
              <SelectTrigger
                aria-label="排序"
                className="scraps-debossed h-9 rounded-md text-xs font-medium"
                title="选择账号排序"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {sortOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {attributeFilterConfigs.map((config) => (
            <div className="lg:col-span-2" key={config.attributeKey}>
              <Select
                value={attributeSelections[config.urlKey] ?? "all"}
                onValueChange={(value) =>
                  applyImmediateUpdate({
                    attributeSelections: {
                      ...attributeSelections,
                      [config.urlKey]: value,
                    },
                  })
                }
              >
                <SelectTrigger
                  aria-label={`${config.label}数量`}
                  className="scraps-debossed h-9 rounded-md text-xs font-medium"
                  title={`筛选${config.label}数量`}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {config.options.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ))}
        </div>

        {/* Active Filter Chips Bar */}
        {activeChips.length > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                <SlidersHorizontal size={11} />
                生效筛选 ({activeChips.length})
              </span>
              {activeChips.map((chip) => (
                <ScrapsChip
                  key={chip.key}
                  label={chip.label}
                  value={chip.value}
                  onRemove={chip.onRemove}
                />
              ))}
            </div>
            <ScrapsButton
              size="xs"
              title="清空全部筛选条件"
              variant="ghost"
              onClick={clearFilters}
            >
              <RotateCcw size={12} />
              清空全部
            </ScrapsButton>
          </div>
        ) : null}
      </div>

      {/* Empty State */}
      {!error && accounts.length === 0 && !loading ? (
        <div className="scraps-panel flex flex-col items-center gap-3 rounded-md px-4 py-12 text-center">
          <div className="text-sm font-semibold text-foreground">
            暂无符合条件的账号
          </div>
          <p className="text-xs text-muted-foreground">
            试试放宽价格区间、属性筛选或清空搜索关键词。
          </p>
          {activeChips.length > 0 ? (
            <ScrapsButton size="sm" variant="secondary" onClick={clearFilters}>
              <RotateCcw size={13} />
              重置筛选条件
            </ScrapsButton>
          ) : null}
        </div>
      ) : null}

      {/* Account List / Grid + Skeletons */}
      {isSkeletonLoading ? (
        <>
          {viewMode === "list" ? (
            <div className="scraps-panel hidden overflow-hidden rounded-md md:block">
              {Array.from({ length: 8 }).map((_, index) => (
                <div
                  className="flex items-center gap-3 border-b border-border p-3 last:border-b-0"
                  key={index}
                >
                  <Skeleton className="h-14 w-24 shrink-0 rounded-[5px]" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-2/3" />
                    <Skeleton className="h-3 w-1/3" />
                  </div>
                  <Skeleton className="h-6 w-20" />
                </div>
              ))}
            </div>
          ) : null}
          <div
            className={
              viewMode === "list"
                ? "grid grid-cols-1 gap-3 sm:grid-cols-2 md:hidden"
                : "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
            }
          >
            {Array.from({ length: 8 }).map((_, index) => (
              <div
                className="scraps-panel overflow-hidden rounded-md"
                key={index}
              >
                <Skeleton className="aspect-[16/10] rounded-none" />
                <div className="space-y-2.5 p-3">
                  <div className="flex justify-between">
                    <Skeleton className="h-5 w-20" />
                    <Skeleton className="h-5 w-12" />
                  </div>
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-6 w-24" />
                </div>
              </div>
            ))}
          </div>
        </>
      ) : accounts.length > 0 ? (
        viewMode === "list" ? (
          <>
            <div className="scraps-panel hidden overflow-hidden rounded-md md:block">
              {accounts.map((account, index) => (
                <ProductListRow
                  key={account.id}
                  account={account}
                  eager={index < 3}
                />
              ))}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:hidden">
              {accounts.map((account, index) => (
                <ProductCard
                  key={account.id}
                  account={account}
                  eager={index < 2}
                />
              ))}
            </div>
          </>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {accounts.map((account, index) => (
              <ProductCard
                key={account.id}
                account={account}
                eager={index < 2}
              />
            ))}
          </div>
        )
      ) : null}

      {/* Error State */}
      {error ? (
        <ScrapsCallout title="账号加载失败" tone="danger">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-xs text-muted-foreground">{error}</span>
            <ScrapsButton
              disabled={isRetryLoading}
              size="sm"
              title="重新加载账号"
              variant="secondary"
              onClick={retryLastLoad}
            >
              {isRetryLoading ? <Spinner /> : <RefreshCw size={13} />}
              {isRetryLoading ? "重试中..." : "重新加载"}
            </ScrapsButton>
          </div>
        </ScrapsCallout>
      ) : null}

      {/* Infinite Scroll Sentinel */}
      <div
        ref={loadMoreRef}
        className="flex min-h-10 items-center justify-center py-3"
      >
        {loading && accounts.length > 0 && !error ? (
          <span className="inline-flex items-center gap-2 font-mono text-xs text-muted-foreground">
            <Spinner className="size-3.5" />
            {loadingMode === "append" ? "正在加载更多..." : "正在刷新结果..."}
          </span>
        ) : accounts.length > 0 && !error && page >= totalPages ? (
          <span className="font-mono text-xs text-muted-foreground">
            — 已展示全部 {total} 个账号 —
          </span>
        ) : accounts.length > 0 && !error ? (
          <span className="font-mono text-xs text-muted-foreground">
            下滑继续加载
          </span>
        ) : null}
      </div>
    </section>
  );
}

function sameAttributeSelections(
  first: ShopAttributeSelections,
  second: ShopAttributeSelections,
  configs: readonly ShopAttributeFilterConfig[],
) {
  return configs.every(
    (config) =>
      (first[config.urlKey] ?? "all") === (second[config.urlKey] ?? "all"),
  );
}

function isAbortError(error: unknown) {
  return error instanceof Error && error.name === "AbortError";
}
