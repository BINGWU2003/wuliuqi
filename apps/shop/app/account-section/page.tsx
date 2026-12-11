import {
  ArrowRight,
  BadgeCheck,
  ChevronRight,
  Coins,
  Flame,
  ShieldCheck,
  Sparkles,
  Swords,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";

const quickCodmLinks = [
  { href: "/codm-account-page", label: "全部 CODM 账号" },
  { href: "/codm-account-page?mythic=1-4", label: "1–4 神话入门" },
  { href: "/codm-account-page?mythic=5-9", label: "5–9 神话进阶" },
  { href: "/codm-account-page?mythic=10-19", label: "10+ 神话高配" },
  { href: "/codm-account-page?price=0-500", label: "¥500 以内性价比" },
];

const quickSanguoshaLinks = [
  { href: "/sanguosha-account-page", label: "全部三国杀账号" },
  { href: "/sanguosha-account-page?sort=price_asc", label: "低价优先" },
  { href: "/sanguosha-account-page?sort=price_desc", label: "高配收藏" },
];

const tradeSteps = [
  {
    step: "01",
    title: "选号并核验截图",
    description: "按游戏、自定义预算与核心皮肤筛选心仪账号，查看全套实拍截图与编号。",
  },
  {
    step: "02",
    title: "闲鱼 / 微信确认",
    description: "一键复制账号编号与咨询话术，认准「567手游店」确认库存与细节。",
  },
  {
    step: "03",
    title: "担保拍下换绑",
    description: "通过闲鱼担保下单，支持预定与分期沟通，验号无误后完成换绑交付。",
  },
];

export default function AccountSectionPage() {
  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      {/* Breadcrumb */}
      <nav
        aria-label="面包屑"
        className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
      >
        <Link className="hover:text-primary" href="/">
          首页
        </Link>
        <ChevronRight size={13} />
        <span className="font-semibold text-foreground">全部游戏大厅</span>
      </nav>

      {/* Header */}
      <section className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-primary">
            <Sparkles size={14} />
            Game Marketplace Hub
          </div>
          <h1 className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">
            全部游戏账号大厅
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            选择游戏进入 Eldorado 风格专属子市场，支持自定义价格区间与多维属性筛选。
          </p>
        </div>
        <div className="inline-flex w-fit items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400">
          <ShieldCheck size={15} />
          567手游店自营 · 闲鱼担保交易
        </div>
      </section>

      {/* Atmospheric Game Lobby Cards */}
      <section className="grid gap-4 md:grid-cols-2">
        {/* CODM Lobby Card */}
        <div className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-border bg-card bg-gradient-to-br from-amber-500/18 via-orange-500/6 to-transparent p-5 transition-all hover:border-primary/60 hover:shadow-xl hover:shadow-black/25">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="relative size-14 shrink-0 overflow-hidden rounded-xl bg-muted shadow-md ring-1 ring-white/15 sm:size-16">
                  <Image
                    alt="Call of Duty: Mobile 国际服官方图标"
                    className="object-cover"
                    fill
                    sizes="64px"
                    src="/game-icons/codm-global.png"
                  />
                </div>
                <div>
                  <div className="inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                    <Flame size={12} />
                    主营热门
                  </div>
                  <h2 className="mt-1 text-xl font-black tracking-tight">
                    CODM 国际服
                  </h2>
                </div>
              </div>
              <Link
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-primary px-3.5 text-xs font-extrabold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
                href="/codm-account-page"
              >
                进入市场
                <ArrowRight size={14} />
              </Link>
            </div>

            <p className="text-sm leading-6 text-muted-foreground">
              使命召唤手游国际服成品号，支持按
              <strong className="font-semibold text-foreground">
                神话皮肤数、传说皮肤数、自定义预算区间
              </strong>
              精准筛选。
            </p>

            <div className="flex flex-wrap gap-1.5">
              {quickCodmLinks.map((item) => (
                <Link
                  key={item.href}
                  className="rounded-lg border border-border bg-background/80 px-2.5 py-1.5 text-xs font-bold text-foreground/90 transition-colors hover:border-primary/60 hover:text-primary"
                  href={item.href}
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </div>
        </div>

        {/* Sanguosha Lobby Card */}
        <div className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-border bg-card bg-gradient-to-br from-rose-500/18 via-emerald-500/6 to-transparent p-5 transition-all hover:border-rose-500/55 hover:shadow-xl hover:shadow-black/25">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="relative size-14 shrink-0 overflow-hidden rounded-xl bg-muted shadow-md ring-1 ring-white/15 sm:size-16">
                  <Image
                    alt="三国杀官方图标"
                    className="object-cover object-left"
                    fill
                    sizes="64px"
                    src="/game-icons/sanguosha.png"
                  />
                </div>
                <div>
                  <div className="inline-flex items-center gap-1 rounded-md border border-rose-500/35 bg-rose-500/15 px-2 py-0.5 text-[11px] font-bold text-rose-800 dark:text-rose-300">
                    <Swords size={12} />
                    精选武将号
                  </div>
                  <h2 className="mt-1 text-xl font-black tracking-tight">
                    三国杀
                  </h2>
                </div>
              </div>
              <Link
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-primary px-3.5 text-xs font-extrabold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
                href="/sanguosha-account-page"
              >
                进入市场
                <ArrowRight size={14} />
              </Link>
            </div>

            <p className="text-sm leading-6 text-muted-foreground">
              精选高含金量史诗武将与稀有皮肤账号，附带完整仓库实拍图集与详细账号说明。
            </p>

            <div className="flex flex-wrap gap-1.5">
              {quickSanguoshaLinks.map((item) => (
                <Link
                  key={item.href}
                  className="rounded-lg border border-border bg-background/80 px-2.5 py-1.5 text-xs font-bold text-foreground/90 transition-colors hover:border-primary/60 hover:text-primary"
                  href={item.href}
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 3-Step Escrow Flow */}
      <section className="rounded-2xl border border-border bg-card p-5">
        <div className="flex items-center gap-2 text-sm font-extrabold">
          <BadgeCheck className="text-emerald-600 dark:text-emerald-400" size={18} />
          三步安心购号流程
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {tradeSteps.map((item) => (
            <div
              key={item.step}
              className="rounded-xl border border-border/80 bg-background/70 p-4"
            >
              <div className="font-mono text-xs font-extrabold text-primary">
                STEP {item.step}
              </div>
              <div className="mt-1 text-sm font-bold">{item.title}</div>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Linked Service: CODM CP Top-Up */}
      <Link
        className="group flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-card p-5 transition-all hover:border-primary/60 hover:bg-surface-elevated"
        href="/recharge-section"
      >
        <div className="flex items-center gap-3.5">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/15 text-amber-800 dark:text-primary">
            <Coins size={22} />
          </span>
          <div>
            <div className="text-sm font-extrabold sm:text-base">
              需要给 CODM 账号充值 CP？
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
              使用内置 CP 充值方案计算器，自动对比普通与首充双倍最省钱组合。
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-primary">
          打开充值计算器
          <ArrowRight
            className="transition-transform group-hover:translate-x-0.5"
            size={15}
          />
        </span>
      </Link>
    </main>
  );
}
