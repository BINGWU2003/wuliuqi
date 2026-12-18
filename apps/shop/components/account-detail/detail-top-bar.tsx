"use client";

import { ArrowLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useState } from "react";
import {
  armListRestore,
  BROWSE_ORIGIN_CHANGE_EVENT,
  getBrowseReturnOrigin,
  type BrowseReturnOrigin,
} from "@/lib/browse-position";

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

export function DetailTopBar({
  collectionHref,
  collectionTitle,
  serialNumber,
}: {
  collectionHref: string;
  collectionTitle: string;
  serialNumber: string;
}) {
  const router = useRouter();
  const [origin, setOrigin] = useState<BrowseReturnOrigin | null>(null);

  useIsomorphicLayoutEffect(() => {
    const sync = () => setOrigin(getBrowseReturnOrigin());

    sync();
    window.addEventListener(BROWSE_ORIGIN_CHANGE_EVENT, sync);
    window.addEventListener("storage", sync);

    return () => {
      window.removeEventListener(BROWSE_ORIGIN_CHANGE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  function handleBackToList() {
    if (!origin) {
      return;
    }

    armListRestore(origin.url, "return-button");

    if (origin.cursor >= 1 && window.history.length > origin.cursor) {
      window.history.go(-origin.cursor);
      return;
    }

    router.push(origin.url, { scroll: false });
  }

  if (!origin) {
    return (
      <nav
        aria-label="面包屑导航"
        className="flex items-center gap-1.5 overflow-x-auto text-xs text-muted-foreground scrollbar-hide"
      >
        <Link
          className="shrink-0 transition-colors hover:text-foreground"
          href="/"
        >
          首页
        </Link>
        <ChevronRight className="size-3.5 shrink-0 opacity-60" />
        <Link
          className="shrink-0 transition-colors hover:text-foreground"
          href={collectionHref}
        >
          {collectionTitle}
        </Link>
        <ChevronRight className="size-3.5 shrink-0 opacity-60" />
        <span className="truncate font-mono text-foreground">
          {serialNumber}
        </span>
      </nav>
    );
  }

  return (
    <div className="flex items-center justify-between gap-4 text-xs text-muted-foreground">
      <button
        className="group inline-flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
        type="button"
        onClick={handleBackToList}
      >
        <ArrowLeft className="size-3.5 transition-transform duration-150 group-hover:-translate-x-0.5" />
        <span>{origin.label}</span>
      </button>

      <span className="truncate font-mono text-xs text-muted-foreground/80 sm:hidden">
        {serialNumber}
      </span>

      <nav
        aria-label="面包屑导航"
        className="hidden min-w-0 items-center gap-1.5 text-xs text-muted-foreground/80 sm:flex"
      >
        <Link
          className="shrink-0 transition-colors hover:text-foreground"
          href="/"
        >
          首页
        </Link>
        <ChevronRight className="size-3.5 shrink-0 opacity-60" />
        <Link
          className="shrink-0 transition-colors hover:text-foreground"
          href={collectionHref}
        >
          {collectionTitle}
        </Link>
        <ChevronRight className="size-3.5 shrink-0 opacity-60" />
        <span className="truncate font-mono text-foreground/90">
          {serialNumber}
        </span>
      </nav>
    </div>
  );
}
