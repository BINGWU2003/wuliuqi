"use client";

import { ACCOUNT_SORT, HOME_GAME_FILTER } from "@wuliuqi/types";
import type {
  AccountSort,
  HomeGameFilter,
  PublicShopAccount,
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
import {
  ArrowUpRight,
  LayoutGrid,
  List,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ProductCard, ProductListRow } from "@/components/product-card";
import {
  ScrapsBadge,
  ScrapsButton,
  ScrapsCallout,
  ScrapsChip,
  ScrapsSegmentedControl,
} from "@/components/scraps-primitives";
import { fetchHomeAccounts } from "@/lib/client-api";
import {
  gameListHref,
  homeFilterSearchParams,
  priceRangeOption,
  SHOP_PRICE_RANGES,
} from "@/lib/shop-filters";
import type { HomeFilterState, ShopPriceRangeValue } from "@/lib/shop-filters";
import { useAccountViewMode, type AccountViewMode } from "@/lib/view-mode";

const HOME_PAGE_SIZE = 12;

const gameOptions: Array<{ label: string; value: HomeGameFilter }> = [
  { label: "全部游戏", value: HOME_GAME_FILTER.all },
  { label: "CODM", value: HOME_GAME_FILTER.codm },
  { label: "三国杀", value: HOME_GAME_FILTER.sanguosha },
];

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

type HomeSortValue = AccountSort;
type LoadingMode = "initial" | "append" | "filter";

export function HomeAccountFeed({
  initialFilters,
}: {
  initialFilters: HomeFilterState;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [viewMode, setViewMode] = useAccountViewMode();
  const [accounts, setAccounts] = useState<PublicShopAccount[]>([]);
  const gameKey = initialFilters.gameKey;
  const priceRange = initialFilters.priceRange;
  const sort = initialFilters.sort;
  const [nextCursor, setNextCursor] = useState<string | undefined>();
  const [loadingMode, setLoadingMode] = useState<LoadingMode | null>("initial");
  const [error, setError] = useState("");
  const hasLoadedRef = useRef(false);
  const requestIdRef = useRef(0);
  const requestControllerRef = useRef<AbortController | null>(null);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const loadAccounts = useCallback(
    async (mode: LoadingMode, cursor?: string) => {
      const requestId = ++requestIdRef.current;
      const controller = new AbortController();
      const params = new URLSearchParams({
        game_key: gameKey,
        limit: String(HOME_PAGE_SIZE),
        sort,
      });
      const range = priceRangeOption(priceRange);

      if (cursor) {
        params.set("cursor", cursor);
      }

      if (range?.min !== undefined) {
        params.set("min_price", String(range.min));
      }

      if (range?.max !== undefined) {
        params.set("max_price", String(range.max));
      }

      requestControllerRef.current?.abort();
      requestControllerRef.current = controller;
      setLoadingMode(mode);
      setError("");

      try {
        const result = await fetchHomeAccounts(params, {
          signal: controller.signal,
        });

        if (requestId !== requestIdRef.current) {
          return;
        }

        setAccounts((current) =>
          mode === "append" ? [...current, ...result.list] : result.list,
        );
        setNextCursor(result.nextCursor);
      } catch (loadError) {
        if (
          controller.signal.aborted ||
          requestId !== requestIdRef.current ||
          isAbortError(loadError)
        ) {
          return;
        }

        const message =
          loadError instanceof Error ? loadError.message : "加载失败";

        setError(message);
        toast.error(message);
      } finally {
        if (requestId === requestIdRef.current) {
          requestControllerRef.current = null;
          setLoadingMode(null);
        }
      }
    },
    [gameKey, priceRange, sort],
  );

  useEffect(() => {
    const mode = hasLoadedRef.current ? "filter" : "initial";

    hasLoadedRef.current = true;
    void loadAccounts(mode);
  }, [loadAccounts]);

  useEffect(() => {
    return () => {
      requestIdRef.current += 1;
      requestControllerRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!nextCursor || loadingMode !== null || error) {
      return;
    }

    const sentinel = loadMoreRef.current;

    if (!sentinel) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) {
          return;
        }

        observer.disconnect();
        void loadAccounts("append", nextCursor);
      },
      { rootMargin: "360px 0px" },
    );

    observer.observe(sentinel);

    return () => observer.disconnect();
  }, [error, loadAccounts, loadingMode, nextCursor]);

  const loadingInitial = loadingMode === "initial";
  const loadingAppend = loadingMode === "append";
  const loadingFilter = loadingMode === "filter";

  function replaceFilterUrl(nextFilters: HomeFilterState) {
    const query = homeFilterSearchParams(nextFilters).toString();

    router.replace(query ? `${pathname}?${query}` : pathname, {
      scroll: false,
    });
  }

  function updateFilters(partial: Partial<HomeFilterState>) {
    replaceFilterUrl({
      gameKey: partial.gameKey ?? gameKey,
      priceRange: partial.priceRange ?? priceRange,
      sort: partial.sort ?? sort,
    });
  }

  function resetFilters() {
    if (
      gameKey === HOME_GAME_FILTER.all &&
      priceRange === "all" &&
      sort === ACCOUNT_SORT.latest
    ) {
      void loadAccounts("filter");
      return;
    }

    replaceFilterUrl({
      gameKey: HOME_GAME_FILTER.all,
      priceRange: "all",
      sort: ACCOUNT_SORT.latest,
    });
  }

  const dedicatedGameHref =
    gameKey === HOME_GAME_FILTER.all
      ? null
      : gameListHref(gameKey, { gameKey, priceRange, sort });

  const activeChips: Array<{
    key: string;
    label: string;
    onRemove: () => void;
    value: string;
  }> = [];

  if (gameKey !== HOME_GAME_FILTER.all) {
    const label =
      gameOptions.find((option) => option.value === gameKey)?.label ?? gameKey;
    activeChips.push({
      key: "game",
      label: "游戏",
      value: label,
      onRemove: () => updateFilters({ gameKey: HOME_GAME_FILTER.all }),
    });
  }

  if (priceRange !== "all") {
    const label = priceRangeOption(priceRange)?.label ?? priceRange;
    activeChips.push({
      key: "price",
      label: "价格",
      value: label,
      onRemove: () => updateFilters({ priceRange: "all" }),
    });
  }

  if (sort !== ACCOUNT_SORT.latest) {
    const label =
      sortOptions.find((option) => option.value === sort)?.label ?? sort;
    activeChips.push({
      key: "sort",
      label: "排序",
      value: label,
      onRemove: () => updateFilters({ sort: ACCOUNT_SORT.latest }),
    });
  }

  return (
    <section className="space-y-3">
      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <h2 className="text-lg font-bold tracking-tight text-foreground">
            账号市场
          </h2>
          <ScrapsBadge mono tone="neutral">
            最近 3 个月
          </ScrapsBadge>
          <ScrapsBadge mono tone="accent">
            {loadingInitial ? "加载中..." : `已加载 ${accounts.length} 个`}
          </ScrapsBadge>
          {loadingFilter ? (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Spinner className="size-3.5" />
              更新中
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          {dedicatedGameHref ? (
            <Link
              className="scraps-chonk-secondary inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-xs font-medium text-accent-content"
              href={dedicatedGameHref}
            >
              <span>进入专属属性筛选</span>
              <ArrowUpRight size={13} />
            </Link>
          ) : null}
          <ScrapsSegmentedControl
            ariaLabel="账号展示视图"
            className="hidden md:inline-flex"
            options={viewModeOptions}
            value={viewMode}
            onChange={setViewMode}
          />
        </div>
      </div>

      {/* Sentry Discover-style Instant Filter Toolbar */}
      <div className="scraps-panel space-y-2.5 rounded-md p-2.5">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
          <Select
            value={gameKey}
            onValueChange={(value) =>
              updateFilters({ gameKey: value as HomeGameFilter })
            }
          >
            <SelectTrigger
              aria-label="游戏分类"
              className="scraps-debossed h-9 rounded-md text-xs font-medium"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {gameOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={priceRange}
            onValueChange={(value) =>
              updateFilters({ priceRange: value as ShopPriceRangeValue })
            }
          >
            <SelectTrigger
              aria-label="价格区间"
              className="scraps-debossed h-9 rounded-md text-xs font-medium"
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

          <Select
            value={sort}
            onValueChange={(value) =>
              updateFilters({ sort: value as HomeSortValue })
            }
          >
            <SelectTrigger
              aria-label="排序"
              className="scraps-debossed h-9 rounded-md text-xs font-medium"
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

          <ScrapsButton
            className="h-9"
            size="sm"
            title="重置或刷新账号列表"
            variant="secondary"
            onClick={resetFilters}
          >
            <RotateCcw size={13} />
            <span>{activeChips.length > 0 ? "清空筛选" : "刷新"}</span>
          </ScrapsButton>
        </div>

        {/* Active Filter Chips Row */}
        {activeChips.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-2">
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
              <SlidersHorizontal size={11} />
              已选条件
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
        ) : null}
      </div>

      {/* Content */}
      {loadingInitial ? (
        viewMode === "list" ? (
          <div className="scraps-panel hidden overflow-hidden rounded-md md:block">
            {Array.from({ length: 6 }).map((_, index) => (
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
        ) : null
      ) : null}

      {loadingInitial ? (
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
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-6 w-24" />
              </div>
            </div>
          ))}
        </div>
      ) : accounts.length > 0 ? (
        <>
          {viewMode === "list" ? (
            <>
              <div className="scraps-panel hidden overflow-hidden rounded-md md:block">
                {accounts.map((account, index) => (
                  <ProductListRow
                    account={account}
                    eager={index < 3}
                    key={`${account.gameKey}-${account.id}`}
                  />
                ))}
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:hidden">
                {accounts.map((account, index) => (
                  <ProductCard
                    account={account}
                    eager={index < 2}
                    key={`${account.gameKey}-${account.id}`}
                  />
                ))}
              </div>
            </>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {accounts.map((account, index) => (
                <ProductCard
                  account={account}
                  eager={index < 2}
                  key={`${account.gameKey}-${account.id}`}
                />
              ))}
            </div>
          )}
        </>
      ) : !error ? (
        <div className="scraps-panel flex flex-col items-center gap-3 rounded-md px-4 py-12 text-center">
          <div className="text-sm font-semibold text-foreground">
            最近 3 个月暂无符合条件的已上架账号
          </div>
          <p className="text-xs text-muted-foreground">
            可以调整游戏或价格筛选条件，或进入专属游戏页查看全部在售库存。
          </p>
          {activeChips.length > 0 ? (
            <ScrapsButton size="sm" variant="secondary" onClick={resetFilters}>
              <RotateCcw size={13} />
              清空筛选条件
            </ScrapsButton>
          ) : null}
        </div>
      ) : null}

      {error ? (
        <ScrapsCallout title="账号加载失败" tone="danger">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-xs text-muted-foreground">{error}</span>
            <ScrapsButton
              size="sm"
              variant="secondary"
              onClick={() => void loadAccounts("filter")}
            >
              <RefreshCw size={13} />
              重新加载
            </ScrapsButton>
          </div>
        </ScrapsCallout>
      ) : null}

      {accounts.length > 0 && !error ? (
        <div
          ref={nextCursor ? loadMoreRef : undefined}
          className="flex min-h-10 items-center justify-center pt-1"
        >
          {nextCursor && loadingAppend ? (
            <div className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
              <Spinner className="size-3.5" />
              正在加载更多账号...
            </div>
          ) : nextCursor ? null : (
            <span className="font-mono text-xs text-muted-foreground">
              — 已显示全部 {accounts.length} 个结果 —
            </span>
          )}
        </div>
      ) : null}
    </section>
  );
}

function isAbortError(error: unknown) {
  return error instanceof Error && error.name === "AbortError";
}
