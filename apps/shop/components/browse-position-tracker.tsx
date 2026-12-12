"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef } from "react";
import {
  armListRestore,
  clearPendingListRestore,
  getCurrentRelativeUrl,
  getPendingListRestore,
  isSupportedListPath,
  normalizeBrowseUrl,
  syncReturnOriginOnRouteChange,
} from "@/lib/browse-position";

function getInitialNavigationType(): string | null {
  if (typeof window === "undefined" || typeof performance === "undefined") {
    return null;
  }

  try {
    const entries = performance.getEntriesByType("navigation");
    const first = entries[0] as PerformanceNavigationTiming | undefined;
    return first?.type ?? null;
  } catch {
    return null;
  }
}

function BrowsePositionObserver() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.toString();
  const currentUrl = normalizeBrowseUrl(
    search ? `${pathname}?${search}` : pathname,
  );
  const popStateSeenRef = useRef(false);
  const initialHandledRef = useRef(false);

  useEffect(() => {
    const handlePopState = () => {
      popStateSeenRef.current = true;
      const targetUrl = getCurrentRelativeUrl();

      if (isSupportedListPath(targetUrl)) {
        armListRestore(targetUrl, "popstate");
      } else {
        clearPendingListRestore();
      }
    };

    window.addEventListener("popstate", handlePopState, true);
    return () => {
      window.removeEventListener("popstate", handlePopState, true);
    };
  }, []);

  useEffect(() => {
    const isInitial = !initialHandledRef.current;
    initialHandledRef.current = true;

    const isPopState = popStateSeenRef.current;
    popStateSeenRef.current = false;

    const navType = isInitial ? getInitialNavigationType() : null;
    const isInitialHardNavigate = isInitial && navType === "navigate";

    const pending = getPendingListRestore();
    if (
      !isPopState &&
      pending &&
      (pending.source !== "return-button" || pending.url !== currentUrl)
    ) {
      clearPendingListRestore();
    }

    syncReturnOriginOnRouteChange(currentUrl, {
      isInitialHardNavigate,
      isPopState,
    });
  }, [currentUrl]);

  return null;
}

export function BrowsePositionTracker() {
  return (
    <Suspense fallback={null}>
      <BrowsePositionObserver />
    </Suspense>
  );
}
