"use client";

import type { AccountStatus, GameKey, PublicShopAccount } from "@wuliuqi/types";
import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "wuliuqi-shop-recently-viewed";
const CHANGE_EVENT = "wuliuqi:recently-viewed-changed";
const MAX_ITEMS = 8;

export interface RecentlyViewedItem {
  gameKey: GameKey;
  id: number;
  image: string | null;
  price: number;
  serialNumber: string;
  status: AccountStatus;
  title: string;
}

function readStoredItems(): RecentlyViewedItem[] {
  if (typeof window === "undefined") {
    return [];
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);

    if (!raw) {
      return [];
    }

    const parsed: unknown = JSON.parse(raw);

    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.filter(isRecentlyViewedItem).slice(0, MAX_ITEMS);
  } catch {
    return [];
  }
}

function writeStoredItems(items: RecentlyViewedItem[]) {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, MAX_ITEMS)));
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

function isRecentlyViewedItem(value: unknown): value is RecentlyViewedItem {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Record<string, unknown>;

  return (
    (candidate.gameKey === "codm" || candidate.gameKey === "sanguosha") &&
    typeof candidate.id === "number" &&
    typeof candidate.price === "number" &&
    typeof candidate.serialNumber === "string" &&
    typeof candidate.title === "string"
  );
}

export function recordRecentlyViewed(account: PublicShopAccount) {
  const entry: RecentlyViewedItem = {
    gameKey: account.gameKey,
    id: account.id,
    image: account.images[0] ?? null,
    price: account.price,
    serialNumber: account.serialNumber,
    status: account.status,
    title: account.title,
  };

  const existing = readStoredItems().filter(
    (item) => !(item.gameKey === entry.gameKey && item.id === entry.id),
  );

  writeStoredItems([entry, ...existing].slice(0, MAX_ITEMS));
}

export function useRecentlyViewed(enabled = true) {
  const [items, setItems] = useState<RecentlyViewedItem[]>([]);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    const sync = () => setItems(readStoredItems());

    sync();
    window.addEventListener(CHANGE_EVENT, sync);
    window.addEventListener("storage", sync);

    return () => {
      window.removeEventListener(CHANGE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [enabled]);

  const clear = useCallback(() => {
    writeStoredItems([]);
    setItems([]);
  }, []);

  return { clear, items };
}
