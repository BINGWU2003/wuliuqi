import { GAME_KEY, SHOP_GAME_ATTRIBUTE_FILTERS } from "@wuliuqi/types";
import { ArrowRight, Calculator, Gamepad2, SlidersHorizontal } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import {
  ScrapsBadge,
  scrapsButtonClassName,
  ScrapsStatusDot,
} from "@/components/scraps-ui";

const gamePartitions = [
  {
    description:
      "使命召唤手游国际服 / 欧美服精选成品号，支持按神话与传说配置快速筛选核验。",
    gameKey: GAME_KEY.codm,
    href: "/codm-account-page",
    imageAlt: "Call of Duty: Mobile 国际服官方图标",
    imageClassName: "object-center",
    imageSrc: "/game-icons/codm-global.png",
    tag: "CODM",
    tagTone: "codm" as const,
    title: "使命召唤手游 (CODM)",
  },
  {
    description:
      "三国杀精选武将与皮肤成品账号，支持按价格区间与核心账号属性精准筛选。",
    gameKey: GAME_KEY.sanguosha,
    href: "/sanguosha-account-page",
    imageAlt: "三国杀官方图标",
    imageClassName: "object-left",
    imageSrc: "/game-icons/sanguosha.png",
    tag: "三国杀",
    tagTone: "sanguosha" as const,
    title: "三国杀",
  },
] as const;

export default function AccountSectionPage() {
  return (
    <main className="flex flex-col gap-4">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            <Gamepad2 className="text-primary" size={13} />
            ACCOUNT CATALOG
          </div>
          <h1 className="mt-0.5 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            游戏账号专区
          </h1>
          <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
            选择目标游戏分区，进入专属属性筛选与高密度账号目录。
          </p>
        </div>

        <Link
          className={scrapsButtonClassName({
            size: "sm",
            variant: "secondary",
          })}
          href="/recharge-section"
        >
          <Calculator size={14} />
          CODM 充值计算器
        </Link>
      </div>

      {/* Partition Grid */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {gamePartitions.map((game) => {
          const attributeFilters = SHOP_GAME_ATTRIBUTE_FILTERS[game.gameKey];

          return (
            <div
              className="scraps-panel flex flex-col justify-between gap-4 rounded-md p-4 transition-colors hover:border-primary/50"
              key={game.gameKey}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="relative size-12 shrink-0 overflow-hidden rounded-md border border-border bg-secondary shadow-[var(--shadow-low)]">
                      <Image
                        alt={game.imageAlt}
                        className={`object-cover ${game.imageClassName}`}
                        fill
                        sizes="48px"
                        src={game.imageSrc}
                      />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h2 className="truncate text-base font-bold text-foreground">
                          {game.title}
                        </h2>
                        <ScrapsBadge tone={game.tagTone}>
                          {game.tag}
                        </ScrapsBadge>
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                        <ScrapsStatusDot tone="success" />
                        <span>实拍截图 · 闲鱼担保</span>
                      </div>
                    </div>
                  </div>
                </div>

                <p className="text-xs leading-6 text-muted-foreground sm:text-sm">
                  {game.description}
                </p>

                <div className="space-y-1.5 rounded-[5px] border border-border bg-background/70 p-2.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <SlidersHorizontal size={11} />
                    支持筛选维度
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <ScrapsBadge tone="neutral">关键词 / 编号</ScrapsBadge>
                    <ScrapsBadge tone="neutral">价格区间</ScrapsBadge>
                    <ScrapsBadge tone="neutral">上架 / 价格排序</ScrapsBadge>
                    {attributeFilters.map((filter) => (
                      <ScrapsBadge key={filter.attributeKey} tone="accent">
                        {filter.label}
                      </ScrapsBadge>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-border pt-3">
                <span className="font-mono text-xs text-muted-foreground">
                  {game.href}
                </span>
                <Link
                  className={scrapsButtonClassName({
                    size: "sm",
                    variant: "primary",
                  })}
                  href={game.href}
                >
                  进入专区
                  <ArrowRight size={14} />
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </main>
  );
}
