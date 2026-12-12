"use client";

import type { AccountSort, PublicShopAccount } from "@wuliuqi/types";
import { Button } from "@wuliuqi/ui/components/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@wuliuqi/ui/components/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@wuliuqi/ui/components/sheet";
import { Spinner } from "@wuliuqi/ui/components/spinner";
import { cn } from "@wuliuqi/ui/lib/utils";
import { Check, RefreshCw, SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type FormEvent,
} from "react";
import { ProductCard } from "@/components/product-card";
import {
  clearBrowseSnapshot,
  clearPendingListRestore,
  consumeListRestoreSnapshot,
  getAccountCardId,
  normalizeBrowseUrl,
  recordListToDetailTransition,
  restoreBrowseViewportPosition,
  saveBrowseSnapshot,
  type BrowseListSnapshot,
} from "@/lib/browse-position";
import { fetchCollectionPage, fetchSearchResults } from "@/lib/client-api";
import {
  COLLECTION_HANDLES,
  COLLECTIONS_META,
  SHOP_CONFIG,
  type CollectionHandle,
} from "@/lib/config";
import type { CatalogPageResult } from "@/lib/server/catalog";
import {
  buildAccountHref,
  buildCollectionHref,
  buildSearchHref,
  clearCollectionFilters,
  collectionFilterSearchParams,
  countActiveFilters,
  getActiveFilterBadges,
  getAttributeFilterConfigs,
  SHOP_PRICE_RANGES,
  SHOP_SORT_OPTIONS,
  type CollectionFilterState,
  type ShopPriceRangeValue,
} from "@/lib/shop-filters";

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

interface BrowseClientProps {
  filters: CollectionFilterState;
  handle: CollectionHandle;
  initialResult: CatalogPageResult;
  mode: "collection" | "search";
}

export function BrowseClient({
  filters,
  handle,
  initialResult,
  mode,
}: BrowseClientProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const rawSearch = searchParams.toString();
  const [isNavigating, startTransition] = useTransition();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [draftFilters, setDraftFilters] =
    useState<CollectionFilterState>(filters);
  const [accounts, setAccounts] = useState<PublicShopAccount[]>(
    initialResult.list,
  );
  const [page, setPage] = useState(initialResult.pagination.page);
  const [total, setTotal] = useState(initialResult.pagination.total);
  const [totalPages, setTotalPages] = useState(
    initialResult.pagination.totalPages,
  );
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState("");
  const [minPriceText, setMinPriceText] = useState(
    filters.minPrice !== undefined ? String(filters.minPrice) : "",
  );
  const [maxPriceText, setMaxPriceText] = useState(
    filters.maxPrice !== undefined ? String(filters.maxPrice) : "",
  );

  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const loadingMoreRef = useRef(false);
  const pageRef = useRef(initialResult.pagination.page);
  const totalPagesRef = useRef(initialResult.pagination.totalPages);
  const abortRef = useRef<AbortController | null>(null);
  const previousInitialResultRef = useRef(initialResult);
  const consumedRestoreUrlRef = useRef<string | null>(null);
  const [viewportRestoreTarget, setViewportRestoreTarget] =
    useState<BrowseListSnapshot | null>(null);

  const listUrl = useMemo(
    () => normalizeBrowseUrl(rawSearch ? `${pathname}?${rawSearch}` : pathname),
    [pathname, rawSearch],
  );

  useEffect(() => {
    if (previousInitialResultRef.current === initialResult) {
      return;
    }

    previousInitialResultRef.current = initialResult;
    abortRef.current?.abort();
    setViewportRestoreTarget(null);
    setAccounts(initialResult.list);
    setPage(initialResult.pagination.page);
    setTotal(initialResult.pagination.total);
    setTotalPages(initialResult.pagination.totalPages);
    setLoadingMore(false);
    setLoadMoreError("");
    loadingMoreRef.current = false;
    pageRef.current = initialResult.pagination.page;
    totalPagesRef.current = initialResult.pagination.totalPages;
  }, [initialResult]);

  useIsomorphicLayoutEffect(() => {
    if (consumedRestoreUrlRef.current === listUrl) {
      return;
    }

    consumedRestoreUrlRef.current = listUrl;
    const snapshot = consumeListRestoreSnapshot(listUrl);

    if (!snapshot) {
      return;
    }

    if (snapshot.catalog && snapshot.catalog.accounts.length > 0) {
      abortRef.current?.abort();
      setAccounts(snapshot.catalog.accounts);
      setPage(snapshot.catalog.page);
      setTotal(snapshot.catalog.total);
      setTotalPages(snapshot.catalog.totalPages);
      setLoadingMore(false);
      setLoadMoreError("");
      loadingMoreRef.current = false;
      pageRef.current = snapshot.catalog.page;
      totalPagesRef.current = snapshot.catalog.totalPages;
    }

    setViewportRestoreTarget(snapshot);
  }, [listUrl]);

  useIsomorphicLayoutEffect(() => {
    if (!viewportRestoreTarget) {
      return;
    }

    if (
      viewportRestoreTarget.catalog &&
      accounts !== viewportRestoreTarget.catalog.accounts
    ) {
      return;
    }

    return restoreBrowseViewportPosition(viewportRestoreTarget);
  }, [accounts, viewportRestoreTarget]);

  useEffect(() => {
    setDraftFilters(filters);
    setMinPriceText(
      filters.minPrice !== undefined ? String(filters.minPrice) : "",
    );
    setMaxPriceText(
      filters.maxPrice !== undefined ? String(filters.maxPrice) : "",
    );
  }, [filters]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const navigateWithState = useCallback(
    (
      nextState: CollectionFilterState,
      nextHandle: CollectionHandle = handle,
    ) => {
      const href =
        mode === "search"
          ? buildSearchHref(nextState.keyword, nextState)
          : buildCollectionHref(nextHandle, nextState);

      clearPendingListRestore();
      clearBrowseSnapshot(href);
      setViewportRestoreTarget(null);

      startTransition(() => {
        router.replace(href, { scroll: false });
      });
    },
    [handle, mode, router],
  );

  const loadNextPage = useCallback(async () => {
    if (loadingMoreRef.current || pageRef.current >= totalPagesRef.current) {
      return;
    }

    const nextPage = pageRef.current + 1;
    const controller = new AbortController();
    abortRef.current?.abort();
    abortRef.current = controller;

    loadingMoreRef.current = true;
    setViewportRestoreTarget(null);
    setLoadingMore(true);
    setLoadMoreError("");

    try {
      const params = collectionFilterSearchParams(filters, handle);
      params.set("page", String(nextPage));
      params.set("limit", String(SHOP_CONFIG.defaultPageSize));

      const result =
        mode === "search"
          ? await fetchSearchResults(params, { signal: controller.signal })
          : await fetchCollectionPage(handle, params, {
              signal: controller.signal,
            });

      if (controller.signal.aborted) {
        return;
      }

      setAccounts((current) => {
        const seen = new Set(
          current.map((item) => `${item.gameKey}-${item.id}`),
        );
        const nextItems = result.list.filter(
          (item) => !seen.has(`${item.gameKey}-${item.id}`),
        );
        return [...current, ...nextItems];
      });
      setPage(result.pagination.page);
      setTotal(result.pagination.total);
      setTotalPages(result.pagination.totalPages);
      pageRef.current = result.pagination.page;
      totalPagesRef.current = result.pagination.totalPages;
    } catch (error) {
      if (controller.signal.aborted) {
        return;
      }

      const message = error instanceof Error ? error.message : "加载更多失败";
      setLoadMoreError(
        message === "Failed to fetch" ? "加载失败，请检查网络后重试" : message,
      );
    } finally {
      if (!controller.signal.aborted) {
        loadingMoreRef.current = false;
        setLoadingMore(false);
      }
    }
  }, [filters, handle, mode]);

  useEffect(() => {
    const sentinel = loadMoreRef.current;

    if (!sentinel || loadMoreError || page >= totalPages) {
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          void loadNextPage();
        }
      },
      { rootMargin: "420px 0px" },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [loadMoreError, loadNextPage, page, totalPages]);

  const handleCardNavigate = useCallback(
    (account: PublicShopAccount) => {
      const detailHref = buildAccountHref(account.gameKey, account.id);
      setViewportRestoreTarget(null);
      saveBrowseSnapshot({
        anchorCardId: getAccountCardId(account.gameKey, account.id),
        catalog: {
          accounts,
          page: pageRef.current,
          total,
          totalPages: totalPagesRef.current,
        },
        scrollY: window.scrollY,
        url: listUrl,
        viewportWidth: window.innerWidth,
      });
      recordListToDetailTransition(listUrl, detailHref);
    },
    [accounts, listUrl, total],
  );

  const activeFilterCount = countActiveFilters(filters, handle);
  const activeBadges = getActiveFilterBadges(filters, handle);
  const attributeConfigs = getAttributeFilterConfigs(handle);

  const resolvedDraftFilters = resolveDraftFiltersWithInputs(
    draftFilters,
    minPriceText,
    maxPriceText,
  );
  const draftBadges = getActiveFilterBadges(resolvedDraftFilters, handle);
  const draftFilterCount = draftBadges.length;
  const hasDraftChanges =
    collectionFilterSearchParams(resolvedDraftFilters, handle).toString() !==
    collectionFilterSearchParams(filters, handle).toString();
  const hasDraftCustomPrice =
    resolvedDraftFilters.minPrice !== undefined ||
    resolvedDraftFilters.maxPrice !== undefined;

  function handleSheetOpenChange(nextOpen: boolean) {
    if (nextOpen) {
      setDraftFilters(filters);
      setMinPriceText(
        filters.minPrice !== undefined ? String(filters.minPrice) : "",
      );
      setMaxPriceText(
        filters.maxPrice !== undefined ? String(filters.maxPrice) : "",
      );
    }

    setSheetOpen(nextOpen);
  }

  function handleDraftPresetPriceSelect(value: ShopPriceRangeValue) {
    setMinPriceText("");
    setMaxPriceText("");
    setDraftFilters((current) => ({
      ...current,
      maxPrice: undefined,
      minPrice: undefined,
      priceRange: value,
    }));
  }

  function handleDraftAttributeSelect(urlKey: string, value: string) {
    setDraftFilters((current) => {
      const currentValue = current.attributeSelections[urlKey] ?? "all";
      const nextValue = currentValue === value ? "all" : value;

      return {
        ...current,
        attributeSelections: {
          ...current.attributeSelections,
          [urlKey]: nextValue,
        },
      };
    });
  }

  function handleRemoveDraftBadge(nextState: CollectionFilterState) {
    setDraftFilters(nextState);
    if (nextState.minPrice === undefined) {
      setMinPriceText("");
    }
    if (nextState.maxPrice === undefined) {
      setMaxPriceText("");
    }
  }

  function handleResetDraftFilters() {
    setMinPriceText("");
    setMaxPriceText("");
    setDraftFilters(clearCollectionFilters(draftFilters, handle));
  }

  function handleApplyDraftFilters(event?: FormEvent) {
    event?.preventDefault();
    setSheetOpen(false);

    if (!hasDraftChanges) {
      return;
    }

    navigateWithState(resolvedDraftFilters);
  }

  function handleSortChange(nextSort: AccountSort) {
    navigateWithState({
      ...filters,
      sort: nextSort,
    });
  }

  function handleClearAllFilters() {
    navigateWithState(clearCollectionFilters(filters, handle));
  }

  return (
    <div className="space-y-6">
      {mode === "collection" ? (
        <div
          aria-label="切换游戏专区"
          className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-hide"
        >
          {COLLECTION_HANDLES.map((itemHandle) => {
            const meta = COLLECTIONS_META[itemHandle];
            const active = itemHandle === handle;
            const href = buildCollectionHref(itemHandle, {
              maxPrice: filters.maxPrice,
              minPrice: filters.minPrice,
              priceRange: filters.priceRange,
              sort: filters.sort,
            });

            return (
              <Link
                key={itemHandle}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "shrink-0 rounded-full px-4 py-1.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary text-secondary-foreground hover:bg-accent",
                )}
                href={href}
              >
                {meta.shortTitle}
              </Link>
            );
          })}
        </div>
      ) : null}

      <div className="space-y-3 border-y border-border/70 py-3">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-4">
            <Sheet open={sheetOpen} onOpenChange={handleSheetOpenChange}>
              <SheetTrigger asChild>
                <button
                  className="inline-flex h-9 items-center gap-2 rounded-lg text-sm font-medium text-foreground transition-opacity hover:opacity-75"
                  type="button"
                >
                  <SlidersHorizontal className="size-4" />
                  <span>筛选</span>
                  {activeFilterCount > 0 ? (
                    <span className="inline-flex size-5 items-center justify-center rounded-full bg-primary font-mono text-[11px] font-semibold text-primary-foreground">
                      {activeFilterCount}
                    </span>
                  ) : null}
                </button>
              </SheetTrigger>

              <SheetContent
                className="flex w-[88vw] max-w-sm flex-col gap-0 p-0"
                side="left"
              >
                <SheetHeader className="flex h-16 flex-row items-center justify-between border-b border-border px-5 text-left">
                  <div>
                    <SheetTitle className="text-base font-medium">
                      筛选账号
                    </SheetTitle>
                    <SheetDescription className="sr-only">
                      选择价格区间和游戏核心属性，确认后统一筛选账号
                    </SheetDescription>
                  </div>
                  <button
                    aria-label="关闭筛选面板"
                    className="flex size-10 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                    type="button"
                    onClick={() => handleSheetOpenChange(false)}
                  >
                    <X className="size-4" />
                  </button>
                </SheetHeader>

                <div className="min-h-0 flex-1 space-y-7 overflow-y-auto overscroll-contain px-5 py-5">
                  {draftBadges.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-2">
                      {draftBadges.map((badge) => (
                        <button
                          key={badge.id}
                          className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-primary/20"
                          type="button"
                          onClick={() =>
                            handleRemoveDraftBadge(badge.nextState)
                          }
                        >
                          <span>{badge.label}</span>
                          <X className="size-3" />
                        </button>
                      ))}
                      <button
                        className="ml-1 text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
                        type="button"
                        onClick={handleResetDraftFilters}
                      >
                        清空已选
                      </button>
                    </div>
                  ) : null}

                  <div className="space-y-3">
                    <h3 className="text-sm font-medium text-muted-foreground">
                      自定义价格（¥）
                    </h3>
                    <form
                      id="price-filter"
                      className="flex items-center gap-2"
                      onSubmit={handleApplyDraftFilters}
                    >
                      <div className="flex h-11 min-w-0 flex-1 items-center rounded-lg bg-input focus-within:ring-2 focus-within:ring-ring/60 px-2.5">
                        <span className="text-xs text-muted-foreground">¥</span>
                        <input
                          aria-label="最低价格"
                          className="w-full min-w-0 bg-transparent px-1.5 text-base text-foreground outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                          inputMode="numeric"
                          min={0}
                          placeholder="最低价"
                          type="number"
                          value={minPriceText}
                          onChange={(event) =>
                            setMinPriceText(event.target.value)
                          }
                        />
                      </div>
                      <span className="text-muted-foreground">–</span>
                      <div className="flex h-11 min-w-0 flex-1 items-center rounded-lg bg-input focus-within:ring-2 focus-within:ring-ring/60 px-2.5">
                        <span className="text-xs text-muted-foreground">¥</span>
                        <input
                          aria-label="最高价格"
                          className="w-full min-w-0 bg-transparent px-1.5 text-base text-foreground outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                          inputMode="numeric"
                          min={0}
                          placeholder="最高价"
                          type="number"
                          value={maxPriceText}
                          onChange={(event) =>
                            setMaxPriceText(event.target.value)
                          }
                        />
                      </div>
                    </form>
                    {minPriceText &&
                    maxPriceText &&
                    Number(minPriceText) > Number(maxPriceText) ? (
                      <p
                        className="text-sm text-muted-foreground"
                        role="status"
                      >
                        将自动交换最低价和最高价
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-2.5">
                    <h3 className="text-sm font-medium text-muted-foreground">
                      快捷价格区间
                    </h3>
                    <div className="flex flex-col gap-1.5">
                      {SHOP_PRICE_RANGES.map((range) => {
                        const selected =
                          !hasDraftCustomPrice &&
                          resolvedDraftFilters.priceRange === range.value;

                        return (
                          <button
                            key={range.value}
                            aria-pressed={selected}
                            className={cn(
                              "flex items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-accent",
                              selected
                                ? "bg-accent font-medium text-foreground"
                                : "text-muted-foreground",
                            )}
                            type="button"
                            onClick={() =>
                              handleDraftPresetPriceSelect(range.value)
                            }
                          >
                            <span>{range.label}</span>
                            {selected ? <Check className="size-4" /> : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {attributeConfigs.map((config) => (
                    <div key={config.attributeKey} className="space-y-2.5">
                      <h3 className="text-sm font-medium text-muted-foreground">
                        {config.label}
                      </h3>
                      <div className="flex flex-col gap-1.5">
                        {config.options.map((option) => {
                          const selected =
                            (resolvedDraftFilters.attributeSelections[
                              config.urlKey
                            ] ?? "all") === option.value;

                          return (
                            <button
                              key={option.value}
                              aria-pressed={selected}
                              className={cn(
                                "flex items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-accent",
                                selected
                                  ? "bg-accent font-medium text-foreground"
                                  : "text-muted-foreground",
                              )}
                              type="button"
                              onClick={() =>
                                handleDraftAttributeSelect(
                                  config.urlKey,
                                  option.value,
                                )
                              }
                            >
                              <span>{option.label}</span>
                              {selected ? <Check className="size-4" /> : null}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-[1fr_1.6fr] gap-2.5 border-t border-border p-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
                  <Button
                    className="h-10 rounded-lg"
                    disabled={
                      draftFilterCount === 0 && !minPriceText && !maxPriceText
                    }
                    type="button"
                    variant="outline"
                    onClick={handleResetDraftFilters}
                  >
                    重置
                  </Button>
                  <Button
                    className="h-10 rounded-lg"
                    type="submit"
                    form="price-filter"
                  >
                    {hasDraftChanges
                      ? draftFilterCount > 0
                        ? `应用筛选 (${draftFilterCount})`
                        : "应用筛选"
                      : "完成"}
                  </Button>
                </div>
              </SheetContent>
            </Sheet>

            {activeFilterCount > 0 ? (
              <button
                className="text-sm text-muted-foreground underline underline-offset-4 transition-colors hover:text-foreground"
                type="button"
                onClick={handleClearAllFilters}
              >
                清除筛选
              </button>
            ) : null}

            {isNavigating ? (
              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <Spinner />
                更新中
              </span>
            ) : null}
          </div>

          <div className="ml-auto flex items-center gap-4">
            <span className="hidden text-sm text-muted-foreground sm:inline">
              共 {total} 个账号
            </span>
            <Select
              value={filters.sort}
              onValueChange={(value) => handleSortChange(value as AccountSort)}
            >
              <SelectTrigger
                aria-label="排序方式"
                className="h-9 w-auto min-w-[126px] gap-2 border-0 bg-transparent px-1 text-sm font-medium shadow-none focus:ring-0"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                {SHOP_SORT_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {activeBadges.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {activeBadges.map((badge) => (
              <button
                key={badge.id}
                aria-label={`移除筛选：${badge.label}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-medium text-foreground transition-colors hover:bg-accent"
                type="button"
                onClick={() => navigateWithState(badge.nextState)}
              >
                <span>{badge.label}</span>
                <X className="size-3 text-muted-foreground" />
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {accounts.length === 0 ? (
        <div className="py-16 text-center">
          <h2 className="text-xl font-medium text-foreground">
            未找到符合条件的账号
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {mode === "search" && filters.keyword
              ? `没有匹配「${filters.keyword}」的在售账号，试试换个编号或关键词`
              : "尝试放宽价格区间或清除部分筛选条件"}
          </p>
          {activeFilterCount > 0 ? (
            <Button
              className="mt-6 h-10 rounded-lg px-5"
              type="button"
              variant="outline"
              onClick={handleClearAllFilters}
            >
              清除全部筛选
            </Button>
          ) : null}
        </div>
      ) : (
        <div
          aria-busy={isNavigating}
          inert={isNavigating}
          className={cn(
            "grid grid-cols-2 gap-x-4 gap-y-8 transition-opacity duration-200 md:grid-cols-3 lg:grid-cols-4",
            isNavigating && "opacity-60",
          )}
        >
          {accounts.map((account, index) => (
            <ProductCard
              key={`${account.gameKey}-${account.id}`}
              account={account}
              eager={index < 4}
              onNavigate={handleCardNavigate}
            />
          ))}
        </div>
      )}

      {loadMoreError ? (
        <div className="flex flex-col items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-5 py-4 sm:flex-row">
          <div role="alert" className="text-sm text-destructive">
            {loadMoreError}
          </div>
          <Button
            className="h-9 rounded-lg"
            type="button"
            variant="outline"
            onClick={() => void loadNextPage()}
          >
            <RefreshCw className="size-4" />
            重新加载
          </Button>
        </div>
      ) : null}

      {accounts.length > 0 && !loadMoreError ? (
        <div
          ref={loadMoreRef}
          className="flex min-h-12 items-center justify-center py-4 text-sm text-muted-foreground"
        >
          {loadingMore ? (
            <span className="inline-flex items-center gap-2">
              <Spinner />
              正在加载更多
            </span>
          ) : page >= totalPages ? (
            <span>已展示全部 {total} 个账号</span>
          ) : (
            <span>下滑加载更多</span>
          )}
        </div>
      ) : null}
    </div>
  );
}

function resolveDraftFiltersWithInputs(
  draft: CollectionFilterState,
  minPriceText: string,
  maxPriceText: string,
): CollectionFilterState {
  const parsedMin = parseInputPrice(minPriceText);
  const parsedMax = parseInputPrice(maxPriceText);

  if (parsedMin === undefined && parsedMax === undefined) {
    return {
      ...draft,
      maxPrice: undefined,
      minPrice: undefined,
    };
  }

  let minPrice = parsedMin;
  let maxPrice = parsedMax;

  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    [minPrice, maxPrice] = [maxPrice, minPrice];
  }

  return {
    ...draft,
    maxPrice,
    minPrice,
    priceRange: "all",
  };
}

function parseInputPrice(value: string): number | undefined {
  const trimmed = value.trim();

  if (!trimmed) {
    return undefined;
  }

  const parsed = Number(trimmed);

  if (!Number.isFinite(parsed) || parsed < 0) {
    return undefined;
  }

  return Math.floor(parsed);
}
