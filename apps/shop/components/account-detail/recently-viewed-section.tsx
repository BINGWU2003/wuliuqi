"use client";

import type { GameKey } from "@wuliuqi/types";
import Image from "next/image";
import Link from "next/link";
import { formatPrice, getGameLabel } from "@/lib/account-display";
import { useRecentlyViewed } from "@/lib/recently-viewed";
import { buildAccountHref } from "@/lib/shop-filters";

export function RecentlyViewedSection({
  excludeGameKey,
  excludeId,
}: {
  excludeGameKey?: GameKey;
  excludeId?: number;
}) {
  const { items } = useRecentlyViewed(true);

  const visible = items
    .filter(
      (item) => !(item.gameKey === excludeGameKey && item.id === excludeId),
    )
    .slice(0, 4);

  if (visible.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="最近浏览"
      className="space-y-5 border-t border-border/70 pt-10"
    >
      <h2 className="text-xl font-medium tracking-tight sm:text-2xl">
        最近浏览
      </h2>
      <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4">
        {visible.map((item) => (
          <Link
            key={`${item.gameKey}-${item.id}`}
            className="group flex flex-col"
            href={buildAccountHref(item.gameKey, item.id)}
          >
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg bg-muted">
              {item.image ? (
                <Image
                  alt={item.title}
                  className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                  fill
                  sizes="(min-width: 768px) 24vw, 48vw"
                  src={item.image}
                  unoptimized
                />
              ) : (
                <div className="flex size-full items-center justify-center text-xs text-muted-foreground">
                  暂无图片
                </div>
              )}
              <span className="absolute left-2 top-2 rounded-md bg-background/85 px-2 py-0.5 text-[11px] font-medium text-foreground backdrop-blur-sm">
                {getGameLabel(item.gameKey)}
              </span>
            </div>
            <div className="space-y-1 pt-2.5">
              <div className="truncate font-mono text-xs text-muted-foreground">
                {item.serialNumber}
              </div>
              <div className="line-clamp-1 text-sm font-medium text-foreground group-hover:underline">
                {item.title}
              </div>
              <div className="font-mono text-sm font-semibold tabular-nums text-price">
                {formatPrice(item.price)}
              </div>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
