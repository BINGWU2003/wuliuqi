"use client";

import { cn } from "@wuliuqi/ui/lib/utils";
import {
  ArrowRight,
  BadgeCheck,
  BookOpen,
  Camera,
  Coins,
  Crosshair,
  Headphones,
  Search,
  ShieldCheck,
  Swords,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";

const heroHotPresets = [
  { href: "/codm-account-page?mythic=5-9", label: "5–9 神话高配号" },
  { href: "/codm-account-page?mythic=10-19", label: "10+ 神话毕业号" },
  { href: "/codm-account-page?price=0-500", label: "¥500 内入门号" },
  { href: "/sanguosha-account-page", label: "三国杀精选武将" },
  { href: "/recharge-section", label: "CP 充值最省钱方案" },
];

const serviceCategories = [
  {
    badge: "热门",
    href: "/codm-account-page",
    icon: <Crosshair size={16} />,
    label: "CODM 账号",
  },
  {
    href: "/sanguosha-account-page",
    icon: <Swords size={16} />,
    label: "三国杀账号",
  },
  {
    href: "/recharge-section",
    icon: <Coins size={16} />,
    label: "CP 充值计算",
  },
  {
    href: "/guide",
    icon: <BookOpen size={16} />,
    label: "新手购号指南",
  },
];

const heroTrustMetrics = [
  { icon: <ShieldCheck size={15} />, text: "闲鱼平台官方担保" },
  { icon: <Camera size={15} />, text: "全套仓库实拍截图" },
  { icon: <BadgeCheck size={15} />, text: "编号与价格购前核验" },
  { icon: <Headphones size={15} />, text: "支持分期 / 预定答疑" },
];

export function HomeHero() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function onOutsideClick(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setFocused(false);
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setFocused(false);
      }
    }

    document.addEventListener("mousedown", onOutsideClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onOutsideClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  function goSearch(path: "/codm-account-page" | "/sanguosha-account-page") {
    const trimmed = query.trim();
    const href = trimmed ? `${path}?q=${encodeURIComponent(trimmed)}` : path;
    setFocused(false);
    router.push(href);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    goSearch("/codm-account-page");
  }

  const trimmed = query.trim();

  return (
    <section className="relative overflow-x-clip border-b border-border bg-header">
      {/* Subtle Eldorado Gold Ambient Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_70%_55%_at_50%_-10%,rgba(255,194,5,0.14),transparent_70%)]"
      />

      <div className="relative mx-auto flex w-full max-w-7xl flex-col items-center px-4 pb-8 pt-9 text-center sm:px-6 sm:pb-12 sm:pt-14">
        {/* TradeShield Top Pill */}
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1 text-xs font-bold text-emerald-600 dark:text-emerald-400">
          <ShieldCheck size={14} />
          <span>TradeShield · 567手游店官方自营 · 闲鱼担保交易</span>
        </div>

        {/* Headline */}
        <h1 className="mt-4 max-w-3xl text-3xl font-black tracking-tight text-foreground sm:text-5xl sm:leading-[1.15]">
          安全、透明的
          <span className="text-primary"> 精品手游账号 </span>
          交易市场
        </h1>

        <p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground sm:text-base">
          专注 CODM 国际服与三国杀高配账号。全店多图实拍、公开编号一口价，支持精准属性筛选与闲鱼担保下单。
        </p>

        {/* Centered Large Eldorado Hero Search Box */}
        <div className="relative mt-6 w-full max-w-2xl" ref={containerRef}>
          <form
            className={cn(
              "flex h-12 items-center rounded-2xl border bg-card pl-4 pr-1.5 shadow-xl shadow-black/20 transition-all sm:h-14",
              focused
                ? "border-primary ring-2 ring-primary/25"
                : "border-border hover:border-foreground/30",
            )}
            onSubmit={handleSubmit}
          >
            <Search
              className="mr-3 shrink-0 text-muted-foreground"
              size={19}
            />
            <input
              aria-label="搜索游戏账号编号、神话皮肤、三国杀武将"
              className="h-full w-full min-w-0 bg-transparent text-sm font-medium text-foreground placeholder:text-muted-foreground focus:outline-none sm:text-base"
              placeholder="输入账号编号、神话枪名、传说或武将关键词..."
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onFocus={() => setFocused(true)}
            />
            {query ? (
              <button
                aria-label="清空搜索"
                className="mr-1.5 grid size-7 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
                type="button"
                onClick={() => setQuery("")}
              >
                <X size={16} />
              </button>
            ) : null}
            <button
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-extrabold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 sm:h-11 sm:px-6 sm:text-sm"
              type="submit"
            >
              <span>搜账号</span>
              <ArrowRight size={15} className="hidden sm:inline" />
            </button>
          </form>

          {/* Instant Hero Autocomplete Panel */}
          {focused ? (
            <div className="absolute inset-x-0 top-[calc(100%+10px)] z-30 rounded-2xl border border-border bg-popover p-2.5 text-left shadow-2xl shadow-black/45">
              {trimmed ? (
                <div className="space-y-1">
                  <button
                    className="flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors hover:bg-accent"
                    type="button"
                    onClick={() => goSearch("/codm-account-page")}
                  >
                    <span className="flex items-center gap-2.5">
                      <Search className="text-primary" size={16} />
                      <span>
                        在 <strong>CODM 国际服账号</strong> 中搜索 “
                        <span className="text-primary">{trimmed}</span>”
                      </span>
                    </span>
                    <ArrowRight size={15} className="text-muted-foreground" />
                  </button>
                  <button
                    className="flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors hover:bg-accent"
                    type="button"
                    onClick={() => goSearch("/sanguosha-account-page")}
                  >
                    <span className="flex items-center gap-2.5">
                      <Search className="text-rose-400" size={16} />
                      <span>
                        在 <strong>三国杀账号</strong> 中搜索 “
                        <span className="text-primary">{trimmed}</span>”
                      </span>
                    </span>
                    <ArrowRight size={15} className="text-muted-foreground" />
                  </button>
                </div>
              ) : (
                <div className="space-y-2 p-1">
                  <div className="px-2 text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground">
                    热门搜索与快捷筛选
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {heroHotPresets.map((preset) => (
                      <Link
                        key={preset.href}
                        className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-bold text-foreground/90 transition-colors hover:border-primary/60 hover:text-primary"
                        href={preset.href}
                        onClick={() => setFocused(false)}
                      >
                        {preset.label}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>

        {/* Service Category Pills */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {serviceCategories.map((cat) => (
            <Link
              key={cat.href}
              className="group inline-flex items-center gap-2 rounded-xl border border-border bg-card/90 px-3.5 py-2 text-xs font-bold text-foreground transition-all hover:-translate-y-0.5 hover:border-primary/60 hover:bg-surface-elevated sm:px-4 sm:py-2.5 sm:text-sm"
              href={cat.href}
            >
              <span className="text-primary">{cat.icon}</span>
              <span>{cat.label}</span>
              {cat.badge ? (
                <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800 dark:text-primary">
                  {cat.badge}
                </span>
              ) : null}
            </Link>
          ))}
        </div>

        {/* Compact Trust Metrics Strip */}
        <div className="mt-7 grid w-full max-w-4xl grid-cols-2 gap-2 border-t border-border/70 pt-5 sm:grid-cols-4 sm:gap-4">
          {heroTrustMetrics.map((metric) => (
            <div
              key={metric.text}
              className="flex items-center justify-center gap-1.5 text-xs font-semibold text-muted-foreground"
            >
              <span className="text-emerald-600 dark:text-emerald-400">
                {metric.icon}
              </span>
              <span>{metric.text}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
