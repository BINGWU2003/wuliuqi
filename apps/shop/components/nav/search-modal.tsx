"use client";

import type { PublicShopAccount } from "@wuliuqi/types";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@wuliuqi/ui/components/dialog";
import { cn } from "@wuliuqi/ui/lib/utils";
import { ChevronRight, Search, X } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { formatPrice, getGameLabel } from "@/lib/account-display";
import { fetchPredictiveSearch } from "@/lib/client-api";
import { COLLECTIONS_META, GAME_COLLECTIONS, SHOP_CONFIG } from "@/lib/config";
import {
  useRecentlyViewed,
  type RecentlyViewedItem,
} from "@/lib/recently-viewed";
import {
  buildAccountHref,
  buildCollectionHref,
  buildSearchHref,
} from "@/lib/shop-filters";

type SearchDisplayItem = {
  gameLabel: string;
  href: string;
  image: string | null;
  key: string;
  price: number;
  serialNumber: string;
  title: string;
};

export function SearchModal() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen((current) => !current);
      }
    }

    document.addEventListener("keydown", handleShortcut);
    return () => document.removeEventListener("keydown", handleShortcut);
  }, []);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          aria-label="搜索账号"
          className="inline-flex h-9 items-center gap-2 rounded-lg px-2 text-foreground/80 transition-colors hover:bg-accent hover:text-foreground"
          title="搜索账号 (Ctrl/⌘ + K)"
          type="button"
        >
          <Search className="size-4.5" />
          <span className="hidden items-center gap-1 text-xs text-muted-foreground lg:inline-flex">
            <span>搜索</span>
            <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
              ⌘K
            </kbd>
          </span>
        </button>
      </DialogTrigger>
      <SearchModalBody open={open} onClose={() => setOpen(false)} />
    </Dialog>
  );
}

function SearchModalBody({
  onClose,
  open,
}: {
  onClose: () => void;
  open: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PublicShopAccount[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const { clear: clearRecentlyViewed, items: recentlyViewed } =
    useRecentlyViewed(open);

  const trimmedQuery = query.trim();
  const hasQuery = trimmedQuery.length > 0;

  useEffect(() => {
    if (!open) {
      setQuery("");
      setResults(null);
      setLoading(false);
      setActiveIndex(-1);
      return;
    }

    const frame = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    setFailed(false);
    setResults(null);
    if (!open || !hasQuery) {
      setLoading(false);
      setActiveIndex(-1);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setActiveIndex(-1);

    const timer = window.setTimeout(() => {
      fetchPredictiveSearch(trimmedQuery, 5, { signal: controller.signal })
        .then((list) => {
          if (!controller.signal.aborted) {
            setResults(list);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setFailed(true);
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setLoading(false);
          }
        });
    }, 240);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [attempt, hasQuery, open, trimmedQuery]);

  useEffect(() => {
    if (activeIndex >= 0)
      document
        .getElementById(`shop-option-${activeIndex}`)
        ?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  const navigate = useCallback(
    (href: string) => {
      router.push(href);
      requestAnimationFrame(() => onClose());
    },
    [onClose, router],
  );

  const collectionLinks = !hasQuery
    ? [COLLECTIONS_META.all, ...GAME_COLLECTIONS]
    : [];

  const accountItems: SearchDisplayItem[] = hasQuery
    ? (results ?? []).map(accountToDisplayItem)
    : recentlyViewed.slice(0, 5).map(recentToDisplayItem);

  const totalInteractiveItems = collectionLinks.length + accountItems.length;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();

    if (!trimmedQuery) {
      return;
    }

    navigate(buildSearchHref(trimmedQuery));
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown" && totalInteractiveItems > 0) {
      event.preventDefault();
      setActiveIndex((current) =>
        Math.min(current + 1, totalInteractiveItems - 1),
      );
      return;
    }

    if (event.key === "ArrowUp" && totalInteractiveItems > 0) {
      event.preventDefault();
      setActiveIndex((current) => Math.max(current - 1, -1));
      return;
    }

    if (event.key === "Enter" && activeIndex >= 0) {
      event.preventDefault();

      if (activeIndex < collectionLinks.length) {
        const target = collectionLinks[activeIndex];
        if (target) {
          navigate(buildCollectionHref(target.handle));
        }
        return;
      }

      const accountTarget = accountItems[activeIndex - collectionLinks.length];
      if (accountTarget) {
        navigate(accountTarget.href);
      }
    }
  }

  return (
    <DialogContent className="top-[8dvh] max-w-xl translate-y-0 gap-0 overflow-hidden rounded-xl border border-border bg-background p-0 shadow-2xl">
      <DialogTitle className="sr-only">搜索账号</DialogTitle>
      <DialogDescription className="sr-only">
        输入账号编号或关键词，快速搜索 CODM 与三国杀在售账号。
      </DialogDescription>

      <form
        className="flex items-center gap-3 px-4 py-3.5"
        onSubmit={handleSubmit}
      >
        <Search className="size-4 shrink-0 text-muted-foreground" />
        <input
          ref={inputRef}
          aria-label="搜索账号编号或关键词"
          enterKeyHint="search"
          aria-autocomplete="list"
          aria-activedescendant={
            activeIndex >= 0 ? `shop-option-${activeIndex}` : undefined
          }
          aria-controls="shop-search-results"
          aria-expanded={open}
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent text-base text-foreground placeholder:text-muted-foreground/70 focus:outline-none sm:text-sm"
          maxLength={SHOP_CONFIG.searchTermMaxLength}
          name="q"
          placeholder="搜索账号编号、神话/传说关键词..."
          role="combobox"
          type="text"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={handleKeyDown}
        />
        {hasQuery ? (
          <button
            className="h-10 shrink-0 px-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            type="button"
            onClick={() => {
              setQuery("");
              setResults(null);
              inputRef.current?.focus();
            }}
          >
            清除
          </button>
        ) : null}
        <DialogClose asChild>
          <button
            aria-label="关闭搜索"
            className="flex size-10 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            type="button"
          >
            <X className="size-4" />
          </button>
        </DialogClose>
      </form>

      <div
        className="max-h-[60dvh] overflow-y-auto overscroll-contain border-t border-border/70"
        aria-busy={loading}
        id="shop-search-results"
        role="listbox"
      >
        {hasQuery && failed ? (
          <div role="alert" className="p-4 text-center text-sm">
            搜索暂时不可用
            <button
              className="ml-3 h-10 px-3 underline"
              type="button"
              onClick={() => setAttempt((n) => n + 1)}
            >
              重试
            </button>
          </div>
        ) : null}
        {hasQuery && loading && !results ? <SearchSkeleton /> : null}

        {!hasQuery ? (
          <div>
            <div className="px-4 pb-1.5 pt-3 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              专区直达
            </div>
            {collectionLinks.map((collection, index) => (
              <button
                key={collection.handle}
                id={`shop-option-${index}`}
                aria-selected={activeIndex === index}
                className={cn(
                  "flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm text-foreground transition-colors hover:bg-accent/60",
                  activeIndex === index && "bg-accent/60",
                )}
                role="option"
                type="button"
                onClick={() => navigate(buildCollectionHref(collection.handle))}
              >
                <span className="truncate font-medium">{collection.title}</span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
              </button>
            ))}
          </div>
        ) : null}

        {(!hasQuery || results !== null) && accountItems.length > 0 ? (
          <div className={!hasQuery ? "border-t border-border/60" : undefined}>
            <div className="flex items-center justify-between gap-2 px-4 pb-1.5 pt-3">
              <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                {hasQuery ? "匹配账号" : "最近浏览"}
              </span>
              {!hasQuery ? (
                <button
                  className="text-xs text-muted-foreground transition-colors hover:text-foreground"
                  type="button"
                  onClick={() => {
                    clearRecentlyViewed();
                    setActiveIndex(-1);
                    inputRef.current?.focus();
                  }}
                >
                  清空
                </button>
              ) : null}
            </div>
            {accountItems.map((item, index) => {
              const optionIndex = collectionLinks.length + index;

              return (
                <button
                  key={item.key}
                  id={`shop-option-${optionIndex}`}
                  aria-selected={activeIndex === optionIndex}
                  className={cn(
                    "flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-accent/60",
                    activeIndex === optionIndex && "bg-accent/60",
                  )}
                  role="option"
                  type="button"
                  onClick={() => navigate(item.href)}
                >
                  <div className="relative h-12 w-16 shrink-0 overflow-hidden rounded-md bg-muted">
                    {item.image ? (
                      <Image
                        alt={item.title}
                        className="object-cover"
                        fill
                        sizes="64px"
                        src={item.image}
                        unoptimized
                      />
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span className="font-mono">{item.serialNumber}</span>
                      <span>·</span>
                      <span>{item.gameLabel}</span>
                    </div>
                    <div className="mt-0.5 truncate text-sm font-medium text-foreground">
                      {item.title}
                    </div>
                  </div>
                  <div className="shrink-0 font-mono text-sm font-medium text-foreground">
                    {formatPrice(item.price)}
                  </div>
                </button>
              );
            })}
          </div>
        ) : null}

        {hasQuery && !loading && results !== null && results.length === 0 ? (
          <div
            role="status"
            className="px-4 py-8 text-center text-sm text-muted-foreground"
          >
            未找到与「{trimmedQuery}」相关的在售账号
          </div>
        ) : null}

        {hasQuery && (failed || (results !== null && results.length > 0)) ? (
          <div className="border-t border-border/60 px-4 py-3 text-center">
            <button
              className="inline-flex h-9 items-center justify-center rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
              type="button"
              onClick={() => navigate(buildSearchHref(trimmedQuery))}
            >
              查看全部搜索结果
            </button>
          </div>
        ) : null}
      </div>
    </DialogContent>
  );
}

function accountToDisplayItem(account: PublicShopAccount): SearchDisplayItem {
  return {
    gameLabel: getGameLabel(account.gameKey),
    href: buildAccountHref(account.gameKey, account.id),
    image: account.images[0] ?? null,
    key: `${account.gameKey}-${account.id}`,
    price: account.price,
    serialNumber: account.serialNumber,
    title: account.title,
  };
}

function recentToDisplayItem(item: RecentlyViewedItem): SearchDisplayItem {
  return {
    gameLabel: getGameLabel(item.gameKey),
    href: buildAccountHref(item.gameKey, item.id),
    image: item.image,
    key: `recent-${item.gameKey}-${item.id}`,
    price: item.price,
    serialNumber: item.serialNumber,
    title: item.title,
  };
}

function SearchSkeleton() {
  return (
    <div className="space-y-3 px-4 py-3">
      <div className="h-3 w-20 animate-pulse rounded bg-muted" />
      {[0, 1, 2].map((index) => (
        <div key={index} className="flex items-center gap-3 py-1">
          <div className="h-12 w-16 shrink-0 animate-pulse rounded-md bg-muted" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-24 animate-pulse rounded bg-muted" />
            <div className="h-4 w-3/4 animate-pulse rounded bg-muted" />
          </div>
        </div>
      ))}
    </div>
  );
}
