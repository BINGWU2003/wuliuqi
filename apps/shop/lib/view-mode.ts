"use client";

import { useEffect, useState } from "react";

export type AccountViewMode = "grid" | "list";

const VIEW_MODE_STORAGE_KEY = "wuliuqi-shop-account-view-mode";

export function useAccountViewMode() {
  const [viewMode, setViewModeState] = useState<AccountViewMode>("grid");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(VIEW_MODE_STORAGE_KEY);
      if (saved === "grid" || saved === "list") {
        setViewModeState(saved);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  function setViewMode(nextMode: AccountViewMode) {
    setViewModeState(nextMode);
    try {
      window.localStorage.setItem(VIEW_MODE_STORAGE_KEY, nextMode);
    } catch {
      // Ignore storage errors
    }
  }

  return [viewMode, setViewMode] as const;
}
