"use client";

import type { PublicShopAccount } from "@wuliuqi/types";
import { usePathname, useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ProductCard } from "@/components/product-card";
import {
  consumeListRestoreSnapshot,
  getAccountCardId,
  normalizeBrowseUrl,
  recordListToDetailTransition,
  restoreBrowseViewportPosition,
  saveBrowseSnapshot,
  type BrowseListSnapshot,
} from "@/lib/browse-position";
import { buildAccountHref } from "@/lib/shop-filters";

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

export function HomeFeaturedGrid({
  accounts,
}: {
  accounts: PublicShopAccount[];
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const rawSearch = searchParams.toString();
  const listUrl = useMemo(
    () => normalizeBrowseUrl(rawSearch ? `${pathname}?${rawSearch}` : pathname),
    [pathname, rawSearch],
  );
  const consumedUrlRef = useRef<string | null>(null);
  const [viewportRestoreTarget, setViewportRestoreTarget] =
    useState<BrowseListSnapshot | null>(null);

  useIsomorphicLayoutEffect(() => {
    if (consumedUrlRef.current === listUrl) {
      return;
    }

    consumedUrlRef.current = listUrl;
    const snapshot = consumeListRestoreSnapshot(listUrl);

    if (snapshot) {
      setViewportRestoreTarget(snapshot);
    }
  }, [listUrl]);

  useIsomorphicLayoutEffect(() => {
    if (!viewportRestoreTarget) {
      return;
    }

    return restoreBrowseViewportPosition(viewportRestoreTarget);
  }, [viewportRestoreTarget]);

  const handleCardNavigate = useCallback(
    (account: PublicShopAccount) => {
      const detailHref = buildAccountHref(account.gameKey, account.id);
      setViewportRestoreTarget(null);
      saveBrowseSnapshot({
        anchorCardId: getAccountCardId(account.gameKey, account.id),
        scrollY: window.scrollY,
        url: listUrl,
        viewportWidth: window.innerWidth,
      });
      recordListToDetailTransition(listUrl, detailHref);
    },
    [listUrl],
  );

  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4">
      {accounts.map((account, index) => (
        <ProductCard
          key={`${account.gameKey}-${account.id}`}
          account={account}
          eager={index < 4}
          onNavigate={handleCardNavigate}
        />
      ))}
    </div>
  );
}
