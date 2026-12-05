"use client";

import { ACCOUNT_STATUS, GAME_KEY } from "@wuliuqi/types";
import type { PublicShopAccount } from "@wuliuqi/types";
import { ArrowRight, Camera, ChevronRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import {
  CopySerialButton,
  ScrapsBadge,
  type ScrapsBadgeTone,
} from "@/components/scraps-primitives";
import {
  formatPrice,
  getAccountCardBadges,
  getAccountName,
  getStatusLabel,
} from "@/lib/account-display";

function getDetailHref(account: PublicShopAccount) {
  const detailPath =
    account.gameKey === GAME_KEY.sanguosha
      ? "/sanguosha-account-info"
      : "/codm-account-info";

  return `${detailPath}?id=${account.id}`;
}

function getGameTone(gameKey: PublicShopAccount["gameKey"]): ScrapsBadgeTone {
  return gameKey === GAME_KEY.sanguosha ? "sanguosha" : "codm";
}

function getStatusTone(status: PublicShopAccount["status"]): ScrapsBadgeTone {
  if (status === ACCOUNT_STATUS.listed) {
    return "success";
  }

  if (status === ACCOUNT_STATUS.sold) {
    return "danger";
  }

  return "warning";
}

export function ProductCard({
  account,
  eager = false,
}: {
  account: PublicShopAccount;
  eager?: boolean;
}) {
  const name = getAccountName(account);
  const badges = getAccountCardBadges(account);
  const gameBadge = badges[0];
  const attributeBadges = badges.slice(1);
  const detailHref = getDetailHref(account);

  return (
    <Link
      id={`account-card-${account.id}`}
      className="group block h-full rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      href={detailHref}
      scroll={false}
      title={`查看账号详情：${account.serialNumber}`}
    >
      <article className="scraps-panel flex h-full flex-col overflow-hidden rounded-md transition-[border-color,box-shadow,transform] duration-150 group-hover:border-primary/60 group-hover:shadow-[var(--shadow-medium)]">
        {/* Media */}
        <div className="relative aspect-[16/10] bg-secondary">
          {account.images[0] ? (
            <Image
              fill
              className="object-cover transition-transform duration-200 group-hover:scale-[1.02]"
              sizes="(min-width: 1280px) 320px, (min-width: 640px) 50vw, 100vw"
              src={account.images[0]}
              alt={name}
              loading={eager ? "eager" : "lazy"}
              unoptimized
            />
          ) : (
            <div className="flex size-full items-center justify-center font-mono text-xs text-muted-foreground">
              暂无截图
            </div>
          )}

          <div className="absolute left-2 top-2 flex items-center gap-1 rounded-[5px] border border-white/15 bg-[#181225]/80 px-1.5 py-0.5 font-mono text-[11px] font-medium text-white tabular-nums backdrop-blur-sm">
            <Camera size={11} />
            {account.images.length}
          </div>

          {account.status !== ACCOUNT_STATUS.listed ? (
            <div className="absolute right-2 top-2">
              <ScrapsBadge
                className="backdrop-blur-sm"
                tone={getStatusTone(account.status)}
              >
                {getStatusLabel(account.status)}
              </ScrapsBadge>
            </div>
          ) : null}
        </div>

        {/* Body */}
        <div className="flex flex-1 flex-col gap-2.5 p-3">
          {/* Serial + Game Tag */}
          <div className="flex items-center justify-between gap-2">
            <CopySerialButton compact serialNumber={account.serialNumber} />
            {gameBadge ? (
              <ScrapsBadge tone={getGameTone(account.gameKey)}>
                {gameBadge}
              </ScrapsBadge>
            ) : null}
          </div>

          {/* Title */}
          <h3 className="line-clamp-2 min-h-[2.35rem] text-[13px] font-semibold leading-[1.35] text-foreground transition-colors group-hover:text-accent-content">
            {account.title}
          </h3>

          {/* Attribute Tags */}
          <div className="flex min-h-5 flex-wrap content-start gap-1">
            {attributeBadges.map((badge) => (
              <ScrapsBadge key={badge} tone="neutral">
                {badge}
              </ScrapsBadge>
            ))}
          </div>

          {/* Price Footer */}
          <div className="mt-auto flex items-end justify-between gap-2 border-t border-border pt-2.5">
            <div className="min-w-0">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                售价
              </div>
              <div className="truncate font-mono text-xl font-bold leading-tight tracking-tight text-price tabular-nums">
                {formatPrice(account.price)}
              </div>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors group-hover:text-accent-content">
              详情
              <ArrowRight
                className="transition-transform duration-150 group-hover:translate-x-0.5"
                size={13}
              />
            </span>
          </div>
        </div>
      </article>
    </Link>
  );
}

export function ProductListRow({
  account,
  eager = false,
}: {
  account: PublicShopAccount;
  eager?: boolean;
}) {
  const name = getAccountName(account);
  const badges = getAccountCardBadges(account);
  const gameBadge = badges[0];
  const attributeBadges = badges.slice(1);
  const detailHref = getDetailHref(account);

  return (
    <Link
      id={`account-row-${account.id}`}
      className="group grid grid-cols-[96px_minmax(0,1fr)_auto] items-center gap-3 border-b border-border bg-surface px-3 py-2.5 transition-colors last:border-b-0 hover:bg-accent/60 focus-visible:relative focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      href={detailHref}
      scroll={false}
      title={`查看账号详情：${account.serialNumber}`}
    >
      {/* Thumbnail */}
      <div className="relative h-[58px] w-24 shrink-0 overflow-hidden rounded-[5px] border border-border bg-secondary">
        {account.images[0] ? (
          <Image
            fill
            className="object-cover transition-transform duration-200 group-hover:scale-[1.03]"
            sizes="96px"
            src={account.images[0]}
            alt={name}
            loading={eager ? "eager" : "lazy"}
            unoptimized
          />
        ) : (
          <div className="flex size-full items-center justify-center font-mono text-[10px] text-muted-foreground">
            无图
          </div>
        )}
        <span className="absolute bottom-1 left-1 flex items-center gap-0.5 rounded-[3px] bg-[#181225]/80 px-1 py-0.5 font-mono text-[10px] leading-none text-white tabular-nums">
          <Camera size={9} />
          {account.images.length}
        </span>
      </div>

      {/* Main Sentry-Issues-Style Metadata Column */}
      <div className="min-w-0 space-y-1">
        <div className="flex min-w-0 items-center gap-1.5">
          {gameBadge ? (
            <ScrapsBadge tone={getGameTone(account.gameKey)}>
              {gameBadge}
            </ScrapsBadge>
          ) : null}
          <CopySerialButton compact serialNumber={account.serialNumber} />
          {account.status !== ACCOUNT_STATUS.listed ? (
            <ScrapsBadge tone={getStatusTone(account.status)}>
              {getStatusLabel(account.status)}
            </ScrapsBadge>
          ) : null}
          <span className="truncate text-[13px] font-semibold text-foreground transition-colors group-hover:text-accent-content">
            {account.title}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {attributeBadges.map((badge) => (
            <ScrapsBadge key={badge} tone="neutral">
              {badge}
            </ScrapsBadge>
          ))}
          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
            {account.images.length} 张实拍图
          </span>
        </div>
      </div>

      {/* Right Price + Chevron */}
      <div className="flex shrink-0 items-center gap-3 pl-2">
        <div className="text-right">
          <div className="font-mono text-lg font-bold leading-none text-price tabular-nums">
            {formatPrice(account.price)}
          </div>
          <div className="mt-1 text-[10px] font-medium text-muted-foreground">
            {getStatusLabel(account.status)}
          </div>
        </div>
        <ChevronRight
          className="text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-accent-content"
          size={16}
        />
      </div>
    </Link>
  );
}
