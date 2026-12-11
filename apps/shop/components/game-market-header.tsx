import { GAME_KEY, type GameKey } from "@wuliuqi/types";
import { cn } from "@wuliuqi/ui/lib/utils";
import {
  BookOpen,
  ChevronRight,
  Coins,
  Gamepad2,
  ShieldCheck,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

export type GameMarketTab = "accounts" | "recharge" | "guide";

export function GameMarketHeader({
  activeTab = "accounts",
  badgeText,
  gameKey,
  subtitle,
  title,
}: {
  activeTab?: GameMarketTab;
  badgeText?: string;
  gameKey: GameKey;
  subtitle?: string;
  title?: string;
}) {
  const isCodm = gameKey === GAME_KEY.codm;
  const gameName = isCodm ? "CODM 国际服" : "三国杀";
  const resolvedTitle =
    title ??
    (activeTab === "recharge"
      ? "CODM CP 充值计算器"
      : activeTab === "guide"
        ? "CODM 新手与购号指南"
        : isCodm
          ? "CODM 国际服账号市场"
          : "三国杀账号市场");
  const resolvedSubtitle =
    subtitle ??
    (activeTab === "recharge"
      ? "输入已有 CP 与目标转盘，自动计算普通与双倍活动最省钱充值组合。"
      : activeTab === "guide"
        ? "转盘保底 CP 参考、国际服账号注册准备清单与全平台下载指引。"
        : isCodm
          ? "按神话 / 传说皮肤数量与自定义预算精准筛选，全店实拍截图 + 闲鱼担保交易。"
          : "精选高配史诗武将与稀有皮肤账号，全套仓库实拍图集 + 闲鱼担保交易。");

  const currentCrumb =
    activeTab === "recharge"
      ? "CP 充值"
      : activeTab === "guide"
        ? "新手指南"
        : "账号市场";

  return (
    <section className="relative overflow-hidden border-b border-border bg-header">
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-0",
          isCodm
            ? "bg-[radial-gradient(ellipse_65%_70%_at_15%_0%,rgba(255,194,5,0.13),transparent_65%)]"
            : "bg-[radial-gradient(ellipse_65%_70%_at_15%_0%,rgba(244,63,94,0.14),transparent_65%)]",
        )}
      />

      <div className="relative mx-auto w-full max-w-7xl px-4 pt-4 sm:px-6 sm:pt-6">
        {/* Breadcrumb */}
        <nav
          aria-label="面包屑"
          className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-muted-foreground"
        >
          <Link className="transition-colors hover:text-primary" href="/">
            首页
          </Link>
          <ChevronRight size={13} />
          <Link
            className="transition-colors hover:text-primary"
            href="/account-section"
          >
            游戏大厅
          </Link>
          <ChevronRight size={13} />
          <Link
            className="transition-colors hover:text-primary"
            href={isCodm ? "/codm-account-page" : "/sanguosha-account-page"}
          >
            {gameName}
          </Link>
          <ChevronRight size={13} />
          <span className="font-semibold text-foreground">{currentCrumb}</span>
        </nav>

        {/* Title Row */}
        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5 sm:gap-4">
            <div className="relative size-12 shrink-0 overflow-hidden rounded-xl bg-muted shadow-lg ring-1 ring-white/15 sm:size-16 sm:rounded-2xl">
              <Image
                alt={gameName}
                className={cn("object-cover", !isCodm && "object-left")}
                fill
                sizes="64px"
                src={
                  isCodm
                    ? "/game-icons/codm-global.png"
                    : "/game-icons/sanguosha.png"
                }
              />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-black tracking-tight text-foreground sm:text-2xl">
                  {resolvedTitle}
                </h1>
                {badgeText ? (
                  <span className="inline-flex items-center rounded-full border border-border bg-card px-2.5 py-0.5 font-mono text-xs font-extrabold text-primary">
                    {badgeText}
                  </span>
                ) : null}
              </div>
              <p className="mt-1 max-w-2xl text-xs leading-5 text-muted-foreground sm:text-sm">
                {resolvedSubtitle}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-600 dark:text-emerald-400">
              <ShieldCheck size={14} />
              闲鱼担保
            </span>
            <Link
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-bold text-muted-foreground transition-colors hover:border-primary/60 hover:text-foreground"
              href={isCodm ? "/sanguosha-account-page" : "/codm-account-page"}
            >
              切换至{isCodm ? "三国杀" : "CODM"}
            </Link>
          </div>
        </div>

        {/* Eldorado In-Game Service Switcher Tabs */}
        <div
          aria-label={`${gameName}服务分类`}
          className="no-scrollbar mt-5 flex items-center gap-1 overflow-x-auto"
        >
          {isCodm ? (
            <>
              <ServiceTab
                active={activeTab === "accounts"}
                href="/codm-account-page"
                icon={<Gamepad2 size={15} />}
                label="账号市场"
                subLabel="Accounts"
              />
              <ServiceTab
                active={activeTab === "recharge"}
                href="/recharge-section"
                icon={<Coins size={15} />}
                label="CP 充值计算"
                subLabel="Top Up"
              />
              <ServiceTab
                active={activeTab === "guide"}
                href="/guide"
                icon={<BookOpen size={15} />}
                label="新手指南"
                subLabel="Guide"
              />
            </>
          ) : (
            <ServiceTab
              active={activeTab === "accounts"}
              href="/sanguosha-account-page"
              icon={<Gamepad2 size={15} />}
              label="账号市场"
              subLabel="Accounts"
            />
          )}
        </div>
      </div>
    </section>
  );
}

function ServiceTab({
  active,
  href,
  icon,
  label,
  subLabel,
}: {
  active: boolean;
  href: string;
  icon: ReactNode;
  label: string;
  subLabel: string;
}) {
  return (
    <Link
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative inline-flex shrink-0 items-center gap-2 rounded-t-xl px-4 py-2.5 text-xs font-extrabold transition-colors sm:text-sm",
        active
          ? "bg-background text-foreground"
          : "text-muted-foreground hover:bg-card/60 hover:text-foreground",
      )}
      href={href}
    >
      <span className={cn(active ? "text-primary" : "text-muted-foreground")}>
        {icon}
      </span>
      <span>{label}</span>
      <span className="hidden text-[10px] font-semibold uppercase tracking-wider text-muted-foreground sm:inline">
        {subLabel}
      </span>
      {active ? (
        <span className="absolute inset-x-0 top-0 h-0.5 rounded-t-full bg-primary" />
      ) : null}
    </Link>
  );
}
