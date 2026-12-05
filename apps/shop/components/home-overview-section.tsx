"use client";

import { GAME_KEY } from "@wuliuqi/types";
import { cn } from "@wuliuqi/ui/lib/utils";
import {
  BadgeCheck,
  Camera,
  ChevronRight,
  Headphones,
  ShieldCheck,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { HomeCarousel } from "@/components/home-carousel";
import { ScrapsBadge, ScrapsStatusDot } from "@/components/scraps-primitives";
import { gameListHref, type HomeFilterState } from "@/lib/shop-filters";

const trustItems = [
  {
    description: "平台担保更安心",
    icon: <ShieldCheck size={14} />,
    title: "闲鱼担保交易",
  },
  {
    description: "多图展示实拍内容",
    icon: <Camera size={14} />,
    title: "账号实拍截图",
  },
  {
    description: "编号价格先核验",
    icon: <BadgeCheck size={14} />,
    title: "购买前可核验",
  },
  {
    description: "售前咨询及时答疑",
    icon: <Headphones size={14} />,
    title: "售前专属答疑",
  },
] as const;

export function HomeOverviewSection({
  initialFilters,
}: {
  initialFilters: HomeFilterState;
}) {
  const [carouselEmpty, setCarouselEmpty] = useState(false);

  return (
    <section
      aria-label="店铺总览"
      className={cn(
        "grid gap-3",
        carouselEmpty
          ? "grid-cols-1"
          : "grid-cols-1 lg:grid-cols-[minmax(0,1.45fr)_minmax(340px,1fr)]",
      )}
    >
      {carouselEmpty ? null : (
        <HomeCarousel onEmptyChange={setCarouselEmpty} />
      )}

      {/* Right Workbench Panel: Game Shortcuts + Guarantee Strip */}
      <div
        className={cn(
          "scraps-panel flex flex-col justify-between gap-3 rounded-md p-3",
          carouselEmpty && "lg:flex-row lg:items-center lg:gap-4",
        )}
      >
        <div className={cn("space-y-2", carouselEmpty && "lg:flex-1")}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <ScrapsStatusDot tone="accent" />
              游戏专区直达
            </div>
            <ScrapsBadge tone="neutral">2 个分区</ScrapsBadge>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <GameShortcutTile
              description="使命召唤手游"
              href={gameListHref(GAME_KEY.codm, initialFilters)}
              imageAlt="Call of Duty: Mobile 国际服官方图标"
              imageSrc="/game-icons/codm-global.png"
              tag="CODM"
              tagTone="codm"
              title="CODM"
            />
            <GameShortcutTile
              description="武将皮肤账号"
              href={gameListHref(GAME_KEY.sanguosha, initialFilters)}
              imageAlt="三国杀官方图标"
              imageClassName="object-left"
              imageSrc="/game-icons/sanguosha.png"
              tag="三国杀"
              tagTone="sanguosha"
              title="三国杀"
            />
          </div>
        </div>

        <div
          aria-label="交易保障"
          className={cn(
            "grid grid-cols-2 gap-2 border-t border-border pt-2.5",
            carouselEmpty &&
              "lg:w-[440px] lg:shrink-0 lg:border-l lg:border-t-0 lg:pl-4 lg:pt-0",
          )}
        >
          {trustItems.map((item) => (
            <div
              className="flex min-w-0 items-center gap-2 rounded-[5px] border border-border/80 bg-background/70 px-2 py-1.5"
              key={item.title}
            >
              <span className="grid size-6 shrink-0 place-items-center rounded-[4px] border border-border bg-surface text-accent-content">
                {item.icon}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-xs font-semibold leading-tight text-foreground">
                  {item.title}
                </span>
                <span className="block truncate text-[10px] leading-tight text-muted-foreground">
                  {item.description}
                </span>
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function GameShortcutTile({
  description,
  href,
  imageAlt,
  imageClassName,
  imageSrc,
  tag,
  tagTone,
  title,
}: {
  description: string;
  href: string;
  imageAlt: string;
  imageClassName?: string;
  imageSrc: string;
  tag: string;
  tagTone: "codm" | "sanguosha";
  title: string;
}) {
  return (
    <Link
      className="scraps-chonk-secondary group flex items-center gap-2.5 rounded-md p-2.5 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      href={href}
    >
      <span className="relative size-10 shrink-0 overflow-hidden rounded-[5px] border border-border bg-secondary">
        <Image
          alt={imageAlt}
          className={cn("object-cover", imageClassName ?? "object-center")}
          fill
          sizes="40px"
          src={imageSrc}
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-sm font-bold text-foreground">
            {title}
          </span>
          <ScrapsBadge className="hidden xl:inline-flex" tone={tagTone}>
            {tag}
          </ScrapsBadge>
        </span>
        <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
          {description}
        </span>
      </span>
      <ChevronRight
        className="shrink-0 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-accent-content"
        size={15}
      />
    </Link>
  );
}
