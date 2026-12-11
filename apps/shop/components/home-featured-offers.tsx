"use client";

import { ACCOUNT_SORT, HOME_GAME_FILTER } from "@wuliuqi/types";
import type { HomeGameFilter, PublicShopAccount } from "@wuliuqi/types";
import { Button } from "@wuliuqi/ui/components/button";
import { Skeleton } from "@wuliuqi/ui/components/skeleton";
import { toast } from "@wuliuqi/ui/components/sonner";
import { Spinner } from "@wuliuqi/ui/components/spinner";
import { cn } from "@wuliuqi/ui/lib/utils";
import { ArrowRight, Flame, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ProductCard } from "@/components/product-card";
import { fetchHomeAccounts } from "@/lib/client-api";
import {
  getHomeFeaturedSnapshot,
  setHomeFeaturedSnapshot,
  setLastListOrigin,
  updateHomeFeaturedScroll,
} from "@/lib/list-state-cache";

const FEATURED_LIMIT = 8;

const tabs: Array<{ label: string; value: HomeGameFilter }> = [
  { label: "全部精选", value: HOME_GAME_FILTER.all },
  { label: "CODM 国际服", value: HOME_GAME_FILTER.codm },
  { label: "三国杀", value: HOME_GAME_FILTER.sanguosha },
];

export function HomeFeaturedOffers() {
  const [initialSnapshot] = useState(() => getHomeFeaturedSnapshot());
  const [activeGame, setActiveGame] = useState<HomeGameFilter>(
    () => initialSnapshot?.activeGame ?? HOME_GAME_FILTER.all,
  );
  const [accountsByGame, setAccountsByGame] = useState<
    Partial<Record<HomeGameFilter, PublicShopAccount[]>>
  >(() => initialSnapshot?.accountsByGame ?? {});
  const [loading, setLoading] = useState(
    () => !initialSnapshot?.accountsByGame[initialSnapshot.activeGame],
  );
  const [error, setError] = useState("");
  const requestIdRef = useRef(0);
  const accountsByGameRef = useRef(accountsByGame);
  const lastScrollYRef = useRef(initialSnapshot?.scrollY ?? 0);
  const pendingRestoreScrollRef = useRef<number | null>(
    initialSnapshot && initialSnapshot.scrollY > 0
      ? initialSnapshot.scrollY
      : null,
  );

  useEffect(() => {
    accountsByGameRef.current = accountsByGame;
  }, [accountsByGame]);

  useEffect(() => {
    setLastListOrigin({ href: "/" });

    function handleScroll() {
      lastScrollYRef.current = window.scrollY;
      updateHomeFeaturedScroll(window.scrollY);
    }

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      updateHomeFeaturedScroll(lastScrollYRef.current);
    };
  }, []);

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

  const loadFeatured = useCallback(
    async (gameKey: HomeGameFilter, force = false) => {
      const cachedList = accountsByGameRef.current[gameKey];

      if (!force && cachedList) {
        setLoading(false);
        setError("");
        setHomeFeaturedSnapshot({
          accountsByGame: accountsByGameRef.current,
          activeGame: gameKey,
          scrollY: lastScrollYRef.current,
        });
        return;
      }

      const requestId = ++requestIdRef.current;
      const params = new URLSearchParams({
        game_key: gameKey,
        limit: String(FEATURED_LIMIT),
        sort: ACCOUNT_SORT.latest,
      });

      setLoading(true);
      setError("");

      try {
        const result = await fetchHomeAccounts(params);

        if (requestId !== requestIdRef.current) {
          return;
        }

        const nextMap: Partial<Record<HomeGameFilter, PublicShopAccount[]>> = {
          ...accountsByGameRef.current,
          [gameKey]: result.list,
        };
        accountsByGameRef.current = nextMap;
        setAccountsByGame(nextMap);
        setHomeFeaturedSnapshot({
          accountsByGame: nextMap,
          activeGame: gameKey,
          scrollY: lastScrollYRef.current,
        });
      } catch (loadError) {
        if (requestId !== requestIdRef.current) {
          return;
        }

        const message =
          loadError instanceof Error ? loadError.message : "精选账号加载失败";
        setError(message);
        toast.error(message);
      } finally {
        if (requestId === requestIdRef.current) {
          setLoading(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    void loadFeatured(activeGame);
  }, [activeGame, loadFeatured]);

  const accounts = accountsByGame[activeGame] ?? [];

  const viewAllHref =
    activeGame === HOME_GAME_FILTER.sanguosha
      ? "/sanguosha-account-page"
      : "/codm-account-page";

  const viewAllLabel =
    activeGame === HOME_GAME_FILTER.sanguosha
      ? "浏览全部三国杀账号"
      : activeGame === HOME_GAME_FILTER.codm
        ? "浏览全部 CODM 账号"
        : "进入完整账号市场";

  const showSkeleton = loading && accounts.length === 0;

  return (
    <section className="space-y-5">
      {/* Header + 3 Lightweight Tabs */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-primary">
            <Flame size={14} />
            Featured Offers
          </div>
          <h2 className="mt-1 text-xl font-extrabold tracking-tight sm:text-2xl">
            最新精选上架账号
          </h2>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
          <div
            aria-label="切换精选游戏"
            className="inline-flex items-center rounded-xl border border-border bg-card p-1"
            role="tablist"
          >
            {tabs.map((tab) => {
              const active = activeGame === tab.value;
              return (
                <button
                  key={tab.value}
                  aria-selected={active}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-xs font-bold transition-all",
                    active
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                  role="tab"
                  type="button"
                  onClick={() => setActiveGame(tab.value)}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {loading && !showSkeleton ? (
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <Spinner />
            </span>
          ) : null}
        </div>
      </div>

      {/* Grid */}
      {showSkeleton ? (
        <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, index) => (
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
          ))}
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-destructive/30 bg-destructive/10 p-5 text-center sm:flex-row sm:text-left">
          <div className="text-sm text-destructive">{error}</div>
          <Button
            className="h-9 rounded-lg"
            size="sm"
            type="button"
            variant="outline"
            onClick={() => void loadFeatured(activeGame, true)}
          >
            <RefreshCw size={14} />
            重新加载
          </Button>
        </div>
      ) : accounts.length > 0 ? (
        <div
          className={cn(
            "grid grid-cols-2 gap-2.5 transition-opacity sm:gap-4 lg:grid-cols-4",
            loading && "opacity-60",
          )}
        >
          {accounts.map((account, index) => (
            <ProductCard
              account={account}
              eager={index < 4}
              key={`${account.gameKey}-${account.id}`}
            />
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-border bg-card/60 px-4 py-12 text-center text-sm text-muted-foreground">
          当前分类暂无最新上架账号，点击下方进入完整市场查看更多。
        </div>
      )}

      {/* Prominent Eldorado View-All CTA */}
      <div className="flex justify-center pt-1">
        <Button
          asChild
          className="h-11 rounded-xl bg-primary px-7 text-sm font-extrabold text-primary-foreground shadow-md shadow-primary/20 hover:bg-primary/90 dark:bg-primary dark:text-primary-foreground dark:hover:bg-primary/90"
        >
          <Link href={viewAllHref}>
            <span>{viewAllLabel}</span>
            <ArrowRight size={16} />
          </Link>
        </Button>
      </div>
    </section>
  );
}
