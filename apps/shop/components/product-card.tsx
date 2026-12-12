"use client";

import { ACCOUNT_STATUS } from "@wuliuqi/types";
import type { PublicShopAccount } from "@wuliuqi/types";
import { toast } from "@wuliuqi/ui/components/sonner";
import { cn } from "@wuliuqi/ui/lib/utils";
import { Camera, Check, Copy } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState, type MouseEvent } from "react";
import {
  formatPrice,
  getAccountHighlights,
  getAccountName,
  getGameLabel,
  getStatusLabel,
  type HighlightTone,
} from "@/lib/account-display";
import { getAccountCardId } from "@/lib/browse-position";
import { copyText } from "@/lib/clipboard";
import { buildAccountHref } from "@/lib/shop-filters";

const HIGHLIGHT_TONE_CLASSES: Record<HighlightTone, string> = {
  mythic: "bg-rose-500/10 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300",
  legendary:
    "bg-amber-500/12 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300",
  default: "bg-secondary text-secondary-foreground",
};

export function ProductCard({
  account,
  eager = false,
  onNavigate,
}: {
  account: PublicShopAccount;
  eager?: boolean;
  onNavigate?: (account: PublicShopAccount) => void;
}) {
  const [copied, setCopied] = useState(false);
  const href = buildAccountHref(account.gameKey, account.id);
  const name = getAccountName(account);
  const gameLabel = getGameLabel(account.gameKey);
  const highlights = getAccountHighlights(account, 2);
  const isAvailable = account.status === ACCOUNT_STATUS.listed;

  function handleCardLinkClick(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }

    onNavigate?.(account);
  }

  async function handleCopySerial(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.stopPropagation();

    const ok = await copyText(account.serialNumber);

    if (ok) {
      setCopied(true);
      toast.success(`已复制编号：${account.serialNumber}`);
      window.setTimeout(() => setCopied(false), 1600);
    } else {
      toast.error("复制失败，请进入详情页查看");
    }
  }

  return (
    <article
      className="group relative flex h-full flex-col"
      data-slot="product-card"
      id={getAccountCardId(account.gameKey, account.id)}
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg bg-muted">
        {account.images[0] ? (
          <Image
            alt={name}
            className="object-cover transition-transform duration-200 ease-out motion-safe:group-hover:scale-[1.03]"
            fill
            loading={eager ? "eager" : "lazy"}
            sizes="(min-width: 1280px) 24vw, (min-width: 768px) 32vw, 48vw"
            src={account.images[0]}
            unoptimized
          />
        ) : (
          <div className="flex size-full items-center justify-center text-xs text-muted-foreground">
            暂无实拍图
          </div>
        )}

        <div className="pointer-events-none absolute left-2 top-2 flex items-center gap-1.5 rounded-md bg-background/85 px-2 py-0.5 text-[11px] font-medium text-foreground backdrop-blur-sm">
          <span>{gameLabel}</span>
          <span className="opacity-40">·</span>
          <span className="inline-flex items-center gap-0.5 tabular-nums">
            <Camera className="size-3" />
            {account.images.length}
          </span>
        </div>

        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-2 top-2 hidden items-center rounded-md bg-background/90 px-2 py-0.5 text-[11px] font-medium text-foreground shadow-xs ring-1 ring-black/5 backdrop-blur-sm dark:ring-white/10"
          data-slot="return-badge"
        >
          刚刚看过
        </div>

        {!isAvailable ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/55">
            <span className="rounded-md bg-background/95 px-2.5 py-1 text-xs font-medium text-foreground">
              {getStatusLabel(account.status)}
            </span>
          </div>
        ) : null}

        <div className="pointer-events-none absolute inset-x-2 bottom-2 hidden justify-end sm:flex">
          <button
            aria-label={`复制账号编号 ${account.serialNumber}`}
            className="pointer-events-auto relative z-10 inline-flex h-8 items-center gap-1.5 rounded-md bg-background/92 px-2.5 text-xs font-medium text-foreground opacity-0 shadow-sm backdrop-blur-sm transition-all hover:bg-background focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover:opacity-100"
            title={`复制编号：${account.serialNumber}`}
            type="button"
            onClick={(event) => void handleCopySerial(event)}
          >
            {copied ? (
              <Check className="size-3.5 text-positive" />
            ) : (
              <Copy className="size-3.5" />
            )}
            <span>{copied ? "已复制" : "复制编号"}</span>
          </button>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-1.5 pt-3">
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="truncate font-mono">{account.serialNumber}</span>
        </div>

        <h3 className="line-clamp-2 min-h-10 break-words text-sm font-medium leading-5 text-foreground">
          <Link
            className="outline-none after:absolute after:inset-0 focus-visible:underline"
            href={href}
            onClick={handleCardLinkClick}
          >
            {account.title}
          </Link>
        </h3>

        {highlights.length > 0 ? (
          <div className="flex flex-wrap gap-1 pt-0.5">
            {highlights.map((item) => (
              <span
                key={item.label}
                className={cn(
                  "inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-medium",
                  HIGHLIGHT_TONE_CLASSES[item.tone],
                )}
              >
                {item.label}
              </span>
            ))}
          </div>
        ) : null}

        <div className="mt-auto pt-1 font-mono text-lg font-semibold tabular-nums text-price">
          {formatPrice(account.price)}
        </div>
      </div>
    </article>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="flex flex-col">
      <div className="aspect-[4/3] w-full animate-pulse rounded-lg bg-muted" />
      <div className="space-y-2 pt-3">
        <div className="h-3 w-20 animate-pulse rounded bg-muted" />
        <div className="h-4 w-full animate-pulse rounded bg-muted" />
        <div className="h-4 w-2/3 animate-pulse rounded bg-muted" />
        <div className="h-7 w-20 animate-pulse rounded bg-muted" />
      </div>
    </div>
  );
}
