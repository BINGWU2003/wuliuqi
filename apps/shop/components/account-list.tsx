"use client";

import {
  ACCOUNT_SORT,
  DEFAULT_GAME_KEY,
  GAME_KEY,
  SHOP_GAME_ATTRIBUTE_FILTERS,
} from "@wuliuqi/types";
import type {
  AccountSort,
  GameKey,
  PublicShopAccount,
  ShopAttributeFilterConfig,
} from "@wuliuqi/types";
import { Button } from "@wuliuqi/ui/components/button";
import { Card, CardContent } from "@wuliuqi/ui/components/card";
import { Input } from "@wuliuqi/ui/components/input";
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
} from "@wuliuqi/ui/components/sheet";
import { Skeleton } from "@wuliuqi/ui/components/skeleton";
import { toast } from "@wuliuqi/ui/components/sonner";
import { Spinner } from "@wuliuqi/ui/components/spinner";
import { cn } from "@wuliuqi/ui/lib/utils";
import {
  CheckCircle2,
  ChevronDown,
  HelpCircle,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import {
  type FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { GameMarketHeader } from "@/components/game-market-header";
import { ProductCard } from "@/components/product-card";
import { fetchAccounts } from "@/lib/client-api";
import {
  getAccountListSnapshot,
  setAccountListSnapshot,
  setLastListOrigin,
  updateAccountListScroll,
} from "@/lib/list-state-cache";
import {
  accountListSearchParams,
  attributeRangeOption,
  priceRangeOption,
  resolveAccountListPriceBounds,
  SHOP_PRICE_RANGES,
} from "@/lib/shop-filters";
import type {
  AccountListFilterState,
  ShopAttributeSelections,
  ShopPriceRangeValue,
} from "@/lib/shop-filters";

const PAGE_SIZE = 12;

const sortOptions = [
  { label: "最新上架", value: ACCOUNT_SORT.latest },
  { label: "价格从低到高", value: ACCOUNT_SORT.priceAsc },
  { label: "价格从高到低", value: ACCOUNT_SORT.priceDesc },
] as const;

const marketFaqItems = [
  {
    answer:
      "每条在售账号均附带全套高清实拍截图与公开编号。看中后点击「复制咨询话术」或「前往闲鱼购买」，联系官方店铺「567手游店」核验最新库存与细节，确认无误再下单。",
    question: "如何核验账号真实性与当前库存？",
  },
  {
    answer:
      "所有账号均支持通过闲鱼平台担保交易。资金由闲鱼托管，您完成验号与换绑确认后再确认收货，安全透明无风险。",
    question: "购买流程怎么保障交易安全？",
  },
  {
    answer:
      "支持！对于心仪的高配神话/史诗账号，可通过微信或闲鱼联系客服协商预定留号或分期付款方案。",
    question: "高配毕业号支持预定或分期吗？",
  },
  {
    answer:
      "根据国家法律规定，未成年人不得参与虚拟物品交易；数字化商品因其特殊属性，在完成交付换绑后不支持七天无理由退货及三包服务，请在拍前充分核对截图与说明。",
    question: "购买前有哪些售后与合规须知？",
  },
];

type SortValue = AccountSort;
type LoadingMode = "initial" | "replace" | "append" | "retry";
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
  gameKey = DEFAULT_GAME_KEY,
  heading,
  initialFilters,
}: AccountListProps) {
  const pathname = usePathname();
  const router = useRouter();
  const attributeFilterConfigs = SHOP_GAME_ATTRIBUTE_FILTERS[gameKey];

  const priceRange = initialFilters.priceRange;
  const minPrice = initialFilters.minPrice;
  const maxPrice = initialFilters.maxPrice;
  const attributeSelections = initialFilters.attributeSelections;
  const sort = initialFilters.sort;
  const keyword = initialFilters.keyword;

  const filterQueryString = accountListSearchParams(
    initialFilters,
    gameKey,
  ).toString();
  const cacheKey = `${gameKey}|${filterQueryString}`;
  const [initialSnapshot] = useState(() => getAccountListSnapshot(cacheKey));

  const [searchDraft, setSearchDraft] = useState(keyword);
  const [minPriceDraft, setMinPriceDraft] = useState(
    minPrice !== undefined ? String(minPrice) : "",
  );
  const [maxPriceDraft, setMaxPriceDraft] = useState(
    maxPrice !== undefined ? String(maxPrice) : "",
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [accounts, setAccounts] = useState<PublicShopAccount[]>(
    () => initialSnapshot?.accounts ?? [],
  );
  const [page, setPage] = useState(() => initialSnapshot?.page ?? 1);
  const [total, setTotal] = useState(() => initialSnapshot?.total ?? 0);
  const [totalPages, setTotalPages] = useState(
    () => initialSnapshot?.totalPages ?? 0,
  );
  const [loading, setLoading] = useState(() => !initialSnapshot);
  const [loadingMode, setLoadingMode] = useState<LoadingMode | null>(() =>
    initialSnapshot ? null : "initial",
  );
  const [error, setError] = useState("");

  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const loadingRef = useRef(!initialSnapshot);
  const pageRef = useRef(initialSnapshot?.page ?? 1);
  const totalPagesRef = useRef(initialSnapshot?.totalPages ?? 0);
  const errorRef = useRef("");
  const requestIdRef = useRef(0);
  const requestControllerRef = useRef<AbortController | null>(null);
  const hasLoadedRef = useRef(Boolean(initialSnapshot));
  const failedLoadRef = useRef<FailedLoad | null>(null);
  const lastScrollYRef = useRef(initialSnapshot?.scrollY ?? 0);
  const pendingRestoreScrollRef = useRef<number | null>(
    initialSnapshot && initialSnapshot.scrollY > 0
      ? initialSnapshot.scrollY
      : null,
  );
  const accountsRef = useRef<PublicShopAccount[]>(
    initialSnapshot?.accounts ?? [],
  );

  useEffect(() => {
    setSearchDraft(keyword);
  }, [keyword]);

  useEffect(() => {
    setMinPriceDraft(minPrice !== undefined ? String(minPrice) : "");
    setMaxPriceDraft(maxPrice !== undefined ? String(maxPrice) : "");
  }, [maxPrice, minPrice]);

  const replaceFilterUrl = useCallback(
    (nextFilters: AccountListFilterState) => {
      const query = accountListSearchParams(nextFilters, gameKey).toString();

      router.replace(query ? `${pathname}?${query}` : pathname, {
        scroll: false,
      });
    },
    [gameKey, pathname, router],
  );

  // Debounced keyword sync
  useEffect(() => {
    const trimmed = searchDraft.trim();

    if (trimmed === keyword) {
      return;
    }

    const timer = window.setTimeout(() => {
      replaceFilterUrl({
        attributeSelections,
        keyword: trimmed,
        maxPrice,
        minPrice,
        priceRange,
        sort,
      });
    }, 350);

    return () => window.clearTimeout(timer);
  }, [
    attributeSelections,
    keyword,
    maxPrice,
    minPrice,
    priceRange,
    replaceFilterUrl,
    searchDraft,
    sort,
  ]);

  const attributeQueryEntries = useMemo(() => {
    const entries: Array<[string, string]> = [];

    for (const config of attributeFilterConfigs) {
      const option = attributeRangeOption(
        gameKey,
        config.urlKey,
        attributeSelections[config.urlKey] ?? "all",
      );

      if (option?.min !== undefined) {
        entries.push([config.minQueryKey, String(option.min)]);
      }

      if (option?.max !== undefined) {
        entries.push([config.maxQueryKey, String(option.max)]);
      }
    }

    return entries;
  }, [attributeFilterConfigs, attributeSelections, gameKey]);

  const resolvedBounds = useMemo(
    () => resolveAccountListPriceBounds({ maxPrice, minPrice, priceRange }),
    [maxPrice, minPrice, priceRange],
  );

  const loadPage = useCallback(
    async (nextPage: number, mode: LoadingMode, replace: boolean) => {
      const requestId = ++requestIdRef.current;
      const controller = new AbortController();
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

      if (resolvedBounds.min !== undefined) {
        params.set("min_price", String(resolvedBounds.min));
      }

      if (resolvedBounds.max !== undefined) {
        params.set("max_price", String(resolvedBounds.max));
      }

      for (const [key, value] of attributeQueryEntries) {
        params.set(key, value);
      }

      requestControllerRef.current?.abort();
      requestControllerRef.current = controller;
      loadingRef.current = true;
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
        const nextAccounts = replace
          ? result.list
          : [...accountsRef.current, ...result.list];
        accountsRef.current = nextAccounts;
        setAccounts(nextAccounts);
        setPage(result.pagination.page);
        pageRef.current = result.pagination.page;
        setTotal(result.pagination.total);
        setTotalPages(result.pagination.totalPages);
        totalPagesRef.current = result.pagination.totalPages;
        setAccountListSnapshot(cacheKey, {
          accounts: nextAccounts,
          page: result.pagination.page,
          scrollY: replace ? 0 : lastScrollYRef.current,
          total: result.pagination.total,
          totalPages: result.pagination.totalPages,
        });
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
          setLoading(false);
          setLoadingMode(null);
        }
      }
    },
    [
      attributeQueryEntries,
      cacheKey,
      gameKey,
      keyword,
      resolvedBounds.max,
      resolvedBounds.min,
      sort,
    ],
  );

  // Record this list URL as the active origin for detail page Back button
  useEffect(() => {
    setLastListOrigin({
      gameKey,
      href: filterQueryString ? `${pathname}?${filterQueryString}` : pathname,
    });
  }, [filterQueryString, gameKey, pathname]);

  // Continuously capture scroll position so returning from detail restores exact scroll
  useEffect(() => {
    function handleScroll() {
      lastScrollYRef.current = window.scrollY;
      updateAccountListScroll(cacheKey, window.scrollY);
    }

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      updateAccountListScroll(cacheKey, lastScrollYRef.current);
    };
  }, [cacheKey]);

  // Restore scroll position once after hydrating from cache on Back navigation
  useEffect(() => {
    const restoreY = pendingRestoreScrollRef.current;

    if (restoreY === null) {
      return;
    }

    pendingRestoreScrollRef.current = null;
    const rafId = window.requestAnimationFrame(() => {
      window.scrollTo({ top: restoreY, behavior: "instant" });
    });

    return () => window.cancelAnimationFrame(rafId);
  }, []);

  useEffect(() => {
    const cached = getAccountListSnapshot(cacheKey);

    if (cached) {
      requestControllerRef.current?.abort();
      failedLoadRef.current = null;
      accountsRef.current = cached.accounts;
      setAccounts(cached.accounts);
      setPage(cached.page);
      pageRef.current = cached.page;
      setTotal(cached.total);
      setTotalPages(cached.totalPages);
      totalPagesRef.current = cached.totalPages;
      setError("");
      errorRef.current = "";
      setLoading(false);
      loadingRef.current = false;
      setLoadingMode(null);
      hasLoadedRef.current = true;
      return;
    }

    const mode: LoadingMode = hasLoadedRef.current ? "replace" : "initial";

    hasLoadedRef.current = true;
    void loadPage(1, mode, true);
  }, [cacheKey, loadPage]);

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
    errorRef.current = error;
  }, [error, loading, page, totalPages]);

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

  function updatePresetPriceRange(nextRange: ShopPriceRangeValue) {
    setMinPriceDraft("");
    setMaxPriceDraft("");
    replaceFilterUrl({
      attributeSelections,
      keyword: searchDraft.trim(),
      priceRange: nextRange,
      sort,
    });
  }

  function applyCustomPriceRange() {
    let parsedMin = parseDraftPrice(minPriceDraft);
    let parsedMax = parseDraftPrice(maxPriceDraft);

    if (
      parsedMin !== undefined &&
      parsedMax !== undefined &&
      parsedMin > parsedMax
    ) {
      const temp = parsedMin;
      parsedMin = parsedMax;
      parsedMax = temp;
      setMinPriceDraft(String(parsedMin));
      setMaxPriceDraft(String(parsedMax));
    }

    replaceFilterUrl({
      attributeSelections,
      keyword: searchDraft.trim(),
      ...(parsedMin !== undefined ? { minPrice: parsedMin } : {}),
      ...(parsedMax !== undefined ? { maxPrice: parsedMax } : {}),
      priceRange: "all",
      sort,
    });
  }

  function updateAttributeRange(urlKey: string, value: string) {
    replaceFilterUrl({
      attributeSelections: {
        ...attributeSelections,
        [urlKey]: value,
      },
      keyword: searchDraft.trim(),
      maxPrice,
      minPrice,
      priceRange,
      sort,
    });
  }

  function updateSort(nextSort: SortValue) {
    replaceFilterUrl({
      attributeSelections,
      keyword: searchDraft.trim(),
      maxPrice,
      minPrice,
      priceRange,
      sort: nextSort,
    });
  }

  function submitKeywordImmediately() {
    const trimmed = searchDraft.trim();

    if (trimmed === keyword) {
      void loadPage(1, "replace", true);
      return;
    }

    replaceFilterUrl({
      attributeSelections,
      keyword: trimmed,
      maxPrice,
      minPrice,
      priceRange,
      sort,
    });
  }

  function clearFilters() {
    setSearchDraft("");
    setMinPriceDraft("");
    setMaxPriceDraft("");
    const emptyAttributes = Object.fromEntries(
      attributeFilterConfigs.map((config) => [config.urlKey, "all"]),
    );

    replaceFilterUrl({
      attributeSelections: emptyAttributes,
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

  const hasCustomPrice = minPrice !== undefined || maxPrice !== undefined;

  // Compute active filter chips
  const activeChips: Array<{ key: string; label: string; onRemove: () => void }> = [];

  if (keyword) {
    activeChips.push({
      key: "keyword",
      label: `关键词：${keyword}`,
      onRemove: () => {
        setSearchDraft("");
        replaceFilterUrl({
          attributeSelections,
          keyword: "",
          maxPrice,
          minPrice,
          priceRange,
          sort,
        });
      },
    });
  }

  if (hasCustomPrice) {
    const label =
      minPrice !== undefined && maxPrice !== undefined
        ? `¥${minPrice}–¥${maxPrice}`
        : minPrice !== undefined
          ? `≥ ¥${minPrice}`
          : `≤ ¥${maxPrice}`;
    activeChips.push({
      key: "custom-price",
      label: `预算：${label}`,
      onRemove: () => updatePresetPriceRange("all"),
    });
  } else if (priceRange !== "all") {
    const label = priceRangeOption(priceRange)?.label;
    if (label) {
      activeChips.push({
        key: "price",
        label: `预算：${label}`,
        onRemove: () => updatePresetPriceRange("all"),
      });
    }
  }

  for (const config of attributeFilterConfigs) {
    const currentVal = attributeSelections[config.urlKey] ?? "all";
    if (currentVal !== "all") {
      const opt = attributeRangeOption(gameKey, config.urlKey, currentVal);
      if (opt) {
        activeChips.push({
          key: config.urlKey,
          label: `${config.label}：${opt.label}`,
          onRemove: () => updateAttributeRange(config.urlKey, "all"),
        });
      }
    }
  }

  const drawerFilterCount =
    (hasCustomPrice || priceRange !== "all" ? 1 : 0) +
    attributeFilterConfigs.filter(
      (c) => (attributeSelections[c.urlKey] ?? "all") !== "all",
    ).length;

  const isSkeletonLoading = loading && accounts.length === 0 && !error;
  const isReplaceLoading =
    loading && loadingMode !== "append" && !isSkeletonLoading;
  const isRetryLoading = loading && loadingMode === "retry";
  const isCodm = gameKey === GAME_KEY.codm;

  return (
    <div className="flex flex-col">
      {/* Shared Eldorado Game Sub-Marketplace Banner + Service Tabs */}
      <GameMarketHeader
        activeTab="accounts"
        badgeText={isSkeletonLoading ? "加载中..." : `${total} 在售`}
        gameKey={gameKey}
        title={heading}
      />

      <section className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 py-6 sm:px-6 sm:py-7">
        {/* Main 2-Column Layout on Desktop */}
        <div className="grid gap-5 lg:grid-cols-[276px_minmax(0,1fr)] lg:items-start">
          {/* Desktop Left Sticky Filter Sidebar */}
          <aside className="hidden space-y-4 lg:sticky lg:top-20 lg:block">
            <div className="space-y-4 rounded-2xl border border-border bg-card p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-extrabold">
                  <SlidersHorizontal className="text-primary" size={16} />
                  <span>筛选条件</span>
                </div>
                {activeChips.length > 0 || sort !== ACCOUNT_SORT.latest ? (
                  <button
                    className="inline-flex items-center gap-1 text-xs font-bold text-muted-foreground transition-colors hover:text-primary"
                    type="button"
                    onClick={clearFilters}
                  >
                    <RotateCcw size={12} />
                    重置
                  </button>
                ) : null}
              </div>

              {/* Keyword Input */}
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  submitKeywordImmediately();
                }}
              >
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                    size={15}
                  />
                  <Input
                    aria-label="搜索编号或标题"
                    className="h-9 rounded-lg bg-background pl-9 pr-8 text-xs"
                    placeholder="搜编号、神话枪、关键词..."
                    value={searchDraft}
                    onChange={(event) => setSearchDraft(event.target.value)}
                  />
                  {searchDraft ? (
                    <button
                      aria-label="清空搜索词"
                      className="absolute right-2 top-1/2 grid size-5 -translate-y-1/2 place-items-center rounded text-muted-foreground hover:bg-accent hover:text-foreground"
                      type="button"
                      onClick={() => setSearchDraft("")}
                    >
                      <X size={13} />
                    </button>
                  ) : null}
                </div>
              </form>

              <FilterSections
                attributeFilterConfigs={attributeFilterConfigs}
                attributeSelections={attributeSelections}
                hasCustomPrice={hasCustomPrice}
                maxPriceDraft={maxPriceDraft}
                minPriceDraft={minPriceDraft}
                priceRange={priceRange}
                setMaxPriceDraft={setMaxPriceDraft}
                setMinPriceDraft={setMinPriceDraft}
                onApplyCustomPrice={applyCustomPriceRange}
                onAttributeChange={updateAttributeRange}
                onPriceChange={updatePresetPriceRange}
              />
            </div>

            {/* Sidebar TradeShield Card */}
            <div className="rounded-2xl border border-emerald-500/25 bg-card p-4">
              <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                <ShieldCheck size={16} />
                <span>TradeShield 闲鱼担保</span>
              </div>
              <ul className="mt-2.5 space-y-2 text-xs leading-5 text-muted-foreground">
                <li className="flex items-start gap-1.5">
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-500" />
                  <span>全程走闲鱼官方担保，验号无误再确认收货</span>
                </li>
                <li className="flex items-start gap-1.5">
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-500" />
                  <span>支持分期、预定与售前一对一核验</span>
                </li>
              </ul>
            </div>
          </aside>

          {/* Right Main Grid Column */}
          <div className="min-w-0 space-y-3.5">
            {/* Mobile Compact Filter & Search Toolbar */}
            <div className="space-y-2.5 rounded-xl border border-border bg-card p-2.5 lg:hidden">
              <form
                className="relative"
                onSubmit={(event) => {
                  event.preventDefault();
                  submitKeywordImmediately();
                }}
              >
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                  size={15}
                />
                <Input
                  aria-label="搜索账号编号或标题"
                  className="h-9 rounded-lg bg-background pl-9 pr-8 text-sm"
                  placeholder="搜编号、神话枪、关键词..."
                  value={searchDraft}
                  onChange={(event) => setSearchDraft(event.target.value)}
                />
                {searchDraft ? (
                  <button
                    aria-label="清空搜索词"
                    className="absolute right-2 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded text-muted-foreground"
                    type="button"
                    onClick={() => setSearchDraft("")}
                  >
                    <X size={14} />
                  </button>
                ) : null}
              </form>
              <div className="grid grid-cols-[1fr_auto] gap-2">
                <Select
                  value={sort}
                  onValueChange={(value) => updateSort(value as SortValue)}
                >
                  <SelectTrigger
                    aria-label="排序"
                    className="h-9 rounded-lg bg-background text-xs font-bold"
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
                <Button
                  className={cn(
                    "h-9 gap-1.5 rounded-lg px-3.5 text-xs font-bold",
                    drawerFilterCount > 0 &&
                      "border-primary/70 bg-primary/15 text-amber-800 dark:text-primary",
                  )}
                  type="button"
                  variant="outline"
                  onClick={() => setDrawerOpen(true)}
                >
                  <SlidersHorizontal size={14} />
                  <span>筛选</span>
                  {drawerFilterCount > 0 ? (
                    <span className="grid size-4 place-items-center rounded-full bg-primary text-[10px] font-black text-primary-foreground">
                      {drawerFilterCount}
                    </span>
                  ) : null}
                </Button>
              </div>
            </div>

            {/* Desktop Top Results & Sort Bar */}
            <div className="hidden items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-2.5 lg:flex">
              <div className="flex items-center gap-2.5 text-xs text-muted-foreground">
                <span>
                  共匹配{" "}
                  <strong className="font-mono text-sm font-black text-foreground">
                    {total}
                  </strong>{" "}
                  个在售账号
                </span>
                {isReplaceLoading ? (
                  <span className="inline-flex items-center gap-1.5 font-semibold text-primary">
                    <Spinner />
                    <span>更新列表</span>
                  </span>
                ) : null}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-muted-foreground">
                  排序：
                </span>
                <Select
                  value={sort}
                  onValueChange={(value) => updateSort(value as SortValue)}
                >
                  <SelectTrigger
                    aria-label="排序"
                    className="h-8 w-[144px] rounded-lg bg-background text-xs font-bold"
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
            </div>

            {/* Active Removable Filter Chips */}
            {activeChips.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {activeChips.map((chip) => (
                  <button
                    key={chip.key}
                    className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/12 px-2.5 py-1 text-[11px] font-bold text-amber-800 transition-colors hover:bg-primary/20 dark:text-primary"
                    type="button"
                    onClick={chip.onRemove}
                  >
                    <span>{chip.label}</span>
                    <X size={12} />
                  </button>
                ))}
                <button
                  className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-bold text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  type="button"
                  onClick={clearFilters}
                >
                  <RotateCcw size={11} />
                  清空全部
                </button>
              </div>
            ) : null}

            {/* Empty State */}
            {!error && accounts.length === 0 && !loading ? (
              <Card className="rounded-2xl border-dashed border-border bg-card/60 shadow-none">
                <CardContent className="flex flex-col items-center gap-3 p-10 text-center">
                  <div className="text-sm font-extrabold text-foreground">
                    暂无符合条件的在售账号
                  </div>
                  <p className="text-xs text-muted-foreground">
                    可以放宽价格区间、清除部分属性筛选，或更换搜索词。
                  </p>
                  {activeChips.length > 0 ? (
                    <Button
                      className="h-9 rounded-lg"
                      size="sm"
                      type="button"
                      variant="outline"
                      onClick={clearFilters}
                    >
                      <RotateCcw size={14} />
                      重置所有筛选
                    </Button>
                  ) : null}
                </CardContent>
              </Card>
            ) : null}

            {/* Account Offer Cards Grid */}
            <div
              className={cn(
                "grid grid-cols-2 gap-2.5 transition-opacity sm:gap-4 lg:grid-cols-3",
                isReplaceLoading && "opacity-60",
              )}
            >
              {accounts.map((account, index) => (
                <ProductCard
                  key={account.id}
                  account={account}
                  eager={index < 4}
                />
              ))}
              {isSkeletonLoading
                ? Array.from({ length: 6 }).map((_, index) => (
                    <div
                      key={index}
                      className="overflow-hidden rounded-xl border border-border bg-card"
                    >
                      <Skeleton className="aspect-[16/10] rounded-none" />
                      <div className="space-y-2.5 p-3">
                        <Skeleton className="h-3 w-16" />
                        <Skeleton className="h-4 w-full" />
                        <Skeleton className="h-4 w-2/3" />
                        <Skeleton className="h-6 w-20" />
                      </div>
                    </div>
                  ))
                : null}
            </div>

            {error ? (
              <LoadErrorState
                loading={isRetryLoading}
                message={error}
                onRetry={retryLastLoad}
              />
            ) : null}

            <div
              ref={loadMoreRef}
              className="flex min-h-12 items-center justify-center py-4"
            >
              {loading && accounts.length > 0 && !error ? (
                <LoadingLine
                  label={
                    loadingMode === "append"
                      ? "正在加载更多账号..."
                      : "正在刷新结果..."
                  }
                />
              ) : accounts.length > 0 && !error && page >= totalPages ? (
                <span className="text-xs font-medium text-muted-foreground">
                  — 已展示全部 {total} 个账号 —
                </span>
              ) : accounts.length > 0 && !error ? (
                <span className="text-xs text-muted-foreground">
                  下滑加载更多
                </span>
              ) : null}
            </div>
          </div>
        </div>

        {/* Eldorado-Style Bottom Collapsible FAQ Accordion */}
        <section
          id="market-faq"
          className="rounded-2xl border border-border bg-card p-5 sm:p-6"
        >
          <div className="flex items-center gap-2 text-base font-extrabold">
            <HelpCircle className="text-primary" size={18} />
            <h2>
              购买{isCodm ? " CODM 国际服" : "三国杀"}账号常见问题（FAQ）
            </h2>
          </div>

          <div className="mt-4 divide-y divide-border/80">
            {marketFaqItems.map((item, index) => {
              const isOpen = openFaqIndex === index;
              return (
                <div key={item.question} className="py-3 first:pt-0 last:pb-0">
                  <button
                    aria-expanded={isOpen}
                    className="flex w-full items-center justify-between gap-3 text-left text-sm font-bold text-foreground transition-colors hover:text-primary"
                    type="button"
                    onClick={() => setOpenFaqIndex(isOpen ? null : index)}
                  >
                    <span>{item.question}</span>
                    <ChevronDown
                      className={cn(
                        "shrink-0 text-muted-foreground transition-transform",
                        isOpen && "rotate-180 text-primary",
                      )}
                      size={16}
                    />
                  </button>
                  {isOpen ? (
                    <p className="mt-2 pr-6 text-xs leading-6 text-muted-foreground sm:text-sm">
                      {item.answer}
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>
      </section>

      {/* Mobile Bottom Filter Drawer */}
      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent
          className="max-h-[84dvh] rounded-t-2xl border-border bg-card p-0"
          side="bottom"
        >
          <SheetHeader className="border-b border-border px-5 py-4 text-left">
            <SheetTitle className="flex items-center gap-2 text-base font-extrabold">
              <SlidersHorizontal className="text-primary" size={16} />
              <span>筛选{isCodm ? " CODM " : "三国杀"}账号</span>
            </SheetTitle>
            <SheetDescription className="text-xs">
              支持自定义价格区间与快捷筛选，当前共匹配 {total} 个在售账号。
            </SheetDescription>
          </SheetHeader>
          <div className="max-h-[calc(84dvh-134px)] space-y-5 overflow-y-auto px-5 py-4">
            <FilterSections
              attributeFilterConfigs={attributeFilterConfigs}
              attributeSelections={attributeSelections}
              hasCustomPrice={hasCustomPrice}
              maxPriceDraft={maxPriceDraft}
              minPriceDraft={minPriceDraft}
              priceRange={priceRange}
              setMaxPriceDraft={setMaxPriceDraft}
              setMinPriceDraft={setMinPriceDraft}
              onApplyCustomPrice={applyCustomPriceRange}
              onAttributeChange={updateAttributeRange}
              onPriceChange={updatePresetPriceRange}
            />
          </div>
          <div className="grid grid-cols-[auto_1fr] gap-2.5 border-t border-border bg-card px-5 py-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
            <Button
              className="h-10 rounded-lg px-4"
              type="button"
              variant="outline"
              onClick={clearFilters}
            >
              <RotateCcw size={14} />
              重置
            </Button>
            <Button
              className="h-10 rounded-lg bg-primary font-extrabold text-primary-foreground hover:bg-primary/90 dark:bg-primary dark:text-primary-foreground dark:hover:bg-primary/90"
              type="button"
              onClick={() => setDrawerOpen(false)}
            >
              查看 {total} 个账号
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

function FilterSections({
  attributeFilterConfigs,
  attributeSelections,
  hasCustomPrice,
  maxPriceDraft,
  minPriceDraft,
  onApplyCustomPrice,
  onAttributeChange,
  onPriceChange,
  priceRange,
  setMaxPriceDraft,
  setMinPriceDraft,
}: {
  attributeFilterConfigs: readonly ShopAttributeFilterConfig[];
  attributeSelections: ShopAttributeSelections;
  hasCustomPrice: boolean;
  maxPriceDraft: string;
  minPriceDraft: string;
  onApplyCustomPrice: () => void;
  onAttributeChange: (urlKey: string, value: string) => void;
  onPriceChange: (value: ShopPriceRangeValue) => void;
  priceRange: ShopPriceRangeValue;
  setMaxPriceDraft: (value: string) => void;
  setMinPriceDraft: (value: string) => void;
}) {
  function handleCustomPriceSubmit(event: FormEvent) {
    event.preventDefault();
    onApplyCustomPrice();
  }

  return (
    <div className="space-y-4">
      {/* Eldorado Custom Min-Max Price + Presets */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-extrabold uppercase tracking-wide text-muted-foreground">
            价格区间（元）
          </span>
          {hasCustomPrice ? (
            <span className="text-[10px] font-bold text-primary">自定义生效</span>
          ) : null}
        </div>

        <form className="space-y-2" onSubmit={handleCustomPriceSubmit}>
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5">
            <Input
              aria-label="最低价格"
              className="h-8 rounded-lg bg-background px-2.5 font-mono text-xs"
              inputMode="numeric"
              min={0}
              placeholder="最低 ¥"
              type="number"
              value={minPriceDraft}
              onChange={(event) => setMinPriceDraft(event.target.value)}
            />
            <span className="text-xs text-muted-foreground">—</span>
            <Input
              aria-label="最高价格"
              className="h-8 rounded-lg bg-background px-2.5 font-mono text-xs"
              inputMode="numeric"
              min={0}
              placeholder="最高 ¥"
              type="number"
              value={maxPriceDraft}
              onChange={(event) => setMaxPriceDraft(event.target.value)}
            />
          </div>
          <Button
            className="h-8 w-full rounded-lg border-primary/40 bg-primary/12 text-xs font-extrabold text-amber-800 hover:bg-primary hover:text-primary-foreground dark:text-primary dark:hover:text-primary-foreground"
            size="sm"
            type="submit"
            variant="outline"
          >
            应用自定义价格
          </Button>
        </form>

        <div className="grid grid-cols-2 gap-1.5 pt-0.5">
          {SHOP_PRICE_RANGES.map((range) => {
            const active = !hasCustomPrice && priceRange === range.value;
            return (
              <button
                key={range.value}
                aria-pressed={active}
                className={cn(
                  "rounded-lg border px-2.5 py-1.5 text-left text-xs font-semibold transition-all",
                  active
                    ? "border-primary bg-primary/15 text-amber-800 dark:text-primary"
                    : "border-border bg-background/70 text-muted-foreground hover:border-foreground/30 hover:text-foreground",
                )}
                type="button"
                onClick={() => onPriceChange(range.value)}
              >
                {range.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Attribute Filter Groups */}
      {attributeFilterConfigs.map((config) => {
        const selected = attributeSelections[config.urlKey] ?? "all";
        return (
          <div
            key={config.attributeKey}
            className="space-y-2 border-t border-border/70 pt-4"
          >
            <div className="text-xs font-extrabold uppercase tracking-wide text-muted-foreground">
              {config.label}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {config.options.map((option) => {
                const active = selected === option.value;
                return (
                  <button
                    key={option.value}
                    aria-pressed={active}
                    className={cn(
                      "rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-all",
                      active
                        ? "border-primary bg-primary/15 text-amber-800 dark:text-primary"
                        : "border-border bg-background/70 text-muted-foreground hover:border-foreground/30 hover:text-foreground",
                    )}
                    type="button"
                    onClick={() => onAttributeChange(config.urlKey, option.value)}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function parseDraftPrice(value: string): number | undefined {
  if (!value.trim()) {
    return undefined;
  }

  const parsed = Number(value.trim());

  if (!Number.isFinite(parsed) || parsed < 0) {
    return undefined;
  }

  return Math.floor(parsed);
}

function LoadErrorState({
  loading,
  message,
  onRetry,
}: {
  loading: boolean;
  message: string;
  onRetry: () => void;
}) {
  return (
    <Card className="rounded-xl border-destructive/30 bg-destructive/5 shadow-none">
      <CardContent className="flex flex-col items-center gap-3 p-5 text-center sm:flex-row sm:justify-between sm:text-left">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-destructive">
            账号加载失败
          </div>
          <div className="mt-1 text-xs text-muted-foreground">{message}</div>
        </div>
        <Button
          className="h-9 rounded-lg"
          disabled={loading}
          title="重新加载账号"
          type="button"
          variant="outline"
          onClick={onRetry}
        >
          {loading ? <Spinner /> : <RefreshCw size={15} />}
          {loading ? "重试中..." : "重新加载"}
        </Button>
      </CardContent>
    </Card>
  );
}

function LoadingLine({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground sm:text-sm">
      <Spinner />
      {label}
    </span>
  );
}

function isAbortError(error: unknown) {
  return error instanceof Error && error.name === "AbortError";
}
