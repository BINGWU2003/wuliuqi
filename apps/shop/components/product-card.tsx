"use client";

import { ACCOUNT_STATUS, GAME_KEY } from "@wuliuqi/types";
import type { PublicShopAccount } from "@wuliuqi/types";
import { Badge } from "@wuliuqi/ui/components/badge";
import { Card, CardContent } from "@wuliuqi/ui/components/card";
import { toast } from "@wuliuqi/ui/components/sonner";
import { cn } from "@wuliuqi/ui/lib/utils";
import {
  ArrowRight,
  BadgeCheck,
  Camera,
  Check,
  Copy,
  Zap,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { type MouseEvent, useEffect, useRef, useState } from "react";
import {
  formatPrice,
  getAccountHighlightTags,
  getAccountName,
  getGameDisplayLabel,
  getStatusLabel,
  type HighlightTagTone,
} from "@/lib/account-display";
import { copyText } from "@/lib/clipboard";

const toneStyles: Record<HighlightTagTone, string> = {
  mythic:
    "border-rose-500/35 bg-rose-500/14 text-rose-700 dark:border-rose-400/35 dark:bg-rose-500/18 dark:text-rose-300",
  legendary:
    "border-amber-500/35 bg-amber-500/14 text-amber-800 dark:border-amber-400/35 dark:bg-amber-500/16 dark:text-amber-300",
  sanguosha:
    "border-emerald-500/35 bg-emerald-500/14 text-emerald-700 dark:border-emerald-400/35 dark:bg-emerald-500/16 dark:text-emerald-300",
  neutral: "border-border bg-secondary text-secondary-foreground",
};

export function ProductCard({
  account,
  eager = false,
}: {
  account: PublicShopAccount;
  eager?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const name = getAccountName(account);
  const gameLabel = getGameDisplayLabel(account.gameKey);
  const highlightTags = getAccountHighlightTags(account, 2);
  const detailPath =
    account.gameKey === GAME_KEY.sanguosha
      ? "/sanguosha-account-info"
      : "/codm-account-info";
  const coverImage = account.images[0];
  const secondaryImage = account.images[1];

  async function handleCopySerial(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.stopPropagation();

    const ok = await copyText(account.serialNumber);

    if (ok) {
      setCopied(true);
      toast.success(`已复制编号：${account.serialNumber}`);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => setCopied(false), 1600);
    } else {
      toast.error("复制失败，请进入详情页查看编号");
    }
  }

  return (
    <Link
      id={`account-card-${account.id}`}
      className="group block h-full rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      href={`${detailPath}?id=${account.id}`}
      title={`查看账号详情：${account.serialNumber}`}
    >
      <Card className="flex h-full flex-col overflow-hidden rounded-xl border-border bg-card shadow-xs transition-all duration-200 group-hover:-translate-y-0.5 group-hover:border-primary/70 group-hover:shadow-xl group-hover:shadow-black/30">
        {/* Cover Image */}
        <div className="relative aspect-[16/10] overflow-hidden bg-muted">
          {coverImage ? (
            <>
              <Image
                fill
                className={cn(
                  "object-cover transition-transform duration-300 group-hover:scale-[1.04]",
                  secondaryImage && "sm:group-hover:opacity-0",
                )}
                sizes="(min-width: 1024px) 280px, (min-width: 640px) 33vw, 50vw"
                src={coverImage}
                alt={name}
                loading={eager ? "eager" : "lazy"}
                unoptimized
              />
              {secondaryImage ? (
                <Image
                  fill
                  aria-hidden="true"
                  className="hidden object-cover opacity-0 transition-opacity duration-300 sm:block sm:group-hover:opacity-100"
                  sizes="(min-width: 1024px) 280px, 33vw"
                  src={secondaryImage}
                  alt=""
                  loading="lazy"
                  unoptimized
                />
              ) : null}
            </>
          ) : (
            <div className="flex size-full items-center justify-center text-xs text-muted-foreground">
              暂无截图
            </div>
          )}

          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/60 to-transparent" />

          {/* Game Badge (top-left) */}
          <span
            className={cn(
              "absolute left-2 top-2 rounded-md border px-1.5 py-0.5 text-[10px] font-extrabold backdrop-blur-md",
              account.gameKey === GAME_KEY.sanguosha
                ? "border-rose-400/45 bg-black/65 text-rose-200"
                : "border-primary/45 bg-black/65 text-primary",
            )}
          >
            {gameLabel}
          </span>

          {/* Non-listed Status Badge (top-right) */}
          {account.status !== ACCOUNT_STATUS.listed ? (
            <Badge
              className="absolute right-2 top-2 rounded-md border-white/20 bg-black/80 px-1.5 py-0.5 text-[10px] text-white backdrop-blur-md"
              variant="outline"
            >
              {getStatusLabel(account.status)}
            </Badge>
          ) : null}

          {/* Image Count (bottom-right) */}
          <div className="absolute bottom-1.5 right-2 flex items-center gap-1 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-white backdrop-blur-sm">
            <Camera size={11} />
            <span>{account.images.length}</span>
          </div>
        </div>

        {/* Card Body */}
        <CardContent className="flex flex-1 flex-col gap-2 p-2.5 sm:gap-2.5 sm:p-3.5">
          <div className="min-w-0">
            {/* Serial Number + One-click Copy */}
            <div className="flex items-center justify-between gap-1">
              <span className="truncate font-mono text-[11px] font-semibold text-muted-foreground">
                #{account.serialNumber}
              </span>
              <button
                aria-label={`复制账号编号 ${account.serialNumber}`}
                className={cn(
                  "inline-flex shrink-0 items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-bold transition-colors",
                  copied
                    ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
                title="复制账号编号"
                type="button"
                onClick={handleCopySerial}
              >
                {copied ? <Check size={11} /> : <Copy size={11} />}
                <span className="hidden sm:inline">
                  {copied ? "已复制" : "复制"}
                </span>
              </button>
            </div>

            {/* Offer Title */}
            <h3 className="mt-1 line-clamp-2 min-h-[2.3rem] text-xs font-extrabold leading-snug text-foreground transition-colors group-hover:text-primary sm:min-h-[2.6rem] sm:text-[13.5px]">
              {account.title}
            </h3>
          </div>

          {/* Rarity Highlight Badges */}
          <div className="flex min-h-5 flex-wrap content-start gap-1 sm:min-h-6 sm:gap-1.5">
            {highlightTags.map((tag) => (
              <span
                key={tag.label}
                className={cn(
                  "inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-bold leading-none sm:px-2 sm:py-0.5 sm:text-[11px]",
                  toneStyles[tag.tone],
                )}
              >
                {tag.label}
              </span>
            ))}
          </div>

          {/* Eldorado Seller & Escrow Verification Row */}
          <div className="flex items-center justify-between gap-1.5 rounded-lg bg-background/60 px-2 py-1 text-[10px] font-semibold text-muted-foreground sm:text-[11px]">
            <span className="inline-flex min-w-0 items-center gap-1 truncate text-foreground/90">
              <BadgeCheck
                className="shrink-0 text-emerald-500"
                size={13}
              />
              <span className="truncate">567手游店</span>
            </span>
            <span className="inline-flex shrink-0 items-center gap-0.5 text-amber-700 dark:text-primary">
              <Zap size={11} />
              <span className="hidden sm:inline">闲鱼担保</span>
              <span className="sm:hidden">担保</span>
            </span>
          </div>

          {/* Footer Price Row */}
          <div className="mt-auto flex items-end justify-between gap-1.5 border-t border-border/70 pt-2 sm:pt-2.5">
            <div className="min-w-0">
              <div className="hidden text-[10px] font-semibold uppercase tracking-wide text-muted-foreground sm:block">
                一口价
              </div>
              <div className="truncate font-mono text-base font-black tracking-tight text-price sm:text-xl">
                {formatPrice(account.price)}
              </div>
            </div>
            <div className="inline-flex shrink-0 items-center gap-0.5 rounded-lg border border-primary/40 bg-primary/12 px-2 py-1 text-[10px] font-extrabold text-amber-800 transition-all group-hover:border-primary group-hover:bg-primary group-hover:text-primary-foreground sm:px-2.5 sm:py-1.5 sm:text-xs dark:text-primary">
              <span>查看</span>
              <ArrowRight
                className="transition-transform group-hover:translate-x-0.5"
                size={12}
              />
            </div>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}
