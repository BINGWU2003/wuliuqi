import { ContactOptionsButton } from "@/components/contact-options-button";
import { HomeCarousel } from "@/components/home-carousel";
import { HomeFeaturedOffers } from "@/components/home-featured-offers";
import { HomeHero } from "@/components/home-hero";
import { SHOP_XIANYU_URL } from "@/lib/contact";
import {
  ArrowRight,
  BadgeCheck,
  Camera,
  ExternalLink,
  Flame,
  Gamepad2,
  Headphones,
  Lock,
  ShieldCheck,
  Swords,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";

const popularGames = [
  {
    accentGradient:
      "from-amber-500/20 via-orange-500/8 to-card hover:border-primary/60",
    badge: "主营热门",
    badgeIcon: <Flame size={12} />,
    badgeTone:
      "border-amber-500/35 bg-amber-500/15 text-amber-800 dark:text-amber-300",
    description:
      "使命召唤手游国际服成品号，支持按神话 / 传说数量与精准预算筛选。",
    href: "/codm-account-page",
    imageAlt: "Call of Duty: Mobile 国际服官方图标",
    imageClassName: "object-center",
    imageSrc: "/game-icons/codm-global.png",
    links: [
      { href: "/codm-account-page", label: "全部账号" },
      { href: "/codm-account-page?mythic=5-9", label: "5+ 神话号" },
      { href: "/recharge-section", label: "CP 充值计算" },
      { href: "/guide", label: "新手指南" },
    ],
    title: "CODM 国际服",
  },
  {
    accentGradient:
      "from-rose-500/20 via-emerald-500/8 to-card hover:border-rose-500/55",
    badge: "精选武将",
    badgeIcon: <Swords size={12} />,
    badgeTone:
      "border-rose-500/35 bg-rose-500/15 text-rose-800 dark:text-rose-300",
    description:
      "精选高配史诗武将与稀有皮肤账号，全套仓库实拍图集与透明编号定价。",
    href: "/sanguosha-account-page",
    imageAlt: "三国杀官方图标",
    imageClassName: "object-left",
    imageSrc: "/game-icons/sanguosha.png",
    links: [
      { href: "/sanguosha-account-page", label: "全部账号" },
      { href: "/sanguosha-account-page?sort=price_asc", label: "低价入门" },
      { href: "/sanguosha-account-page?sort=price_desc", label: "高配收藏" },
    ],
    title: "三国杀",
  },
];

const tradeShieldPillars = [
  {
    description: "全程支持跳转闲鱼官方店拍下，平台托管资金，验号无误再确认收货。",
    icon: <Lock size={20} />,
    title: "闲鱼担保资金托管",
  },
  {
    description: "每个账号配备全套高清实拍截图，编号、价格与核心皮肤公开透明。",
    icon: <Camera size={20} />,
    title: "全量实拍所见即所得",
  },
  {
    description: "高价毕业号支持预定留号与分期沟通，灵活满足不同预算玩家需求。",
    icon: <BadgeCheck size={20} />,
    title: "支持预定与分期服务",
  },
  {
    description: "567手游店官方自营对接，售前核验细节、换绑指引全程一对一答疑。",
    icon: <Headphones size={20} />,
    title: "自营客服 1 对 1 协助",
  },
];

export default function Home() {
  return (
    <main className="flex flex-col">
      {/* Section 1: Eldorado Full-Bleed Dark Hero */}
      <HomeHero />

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-10 px-4 pt-6 sm:gap-14 sm:px-6 sm:pt-8">
        {/* Compact Backend Promo Strip (auto-hidden when empty) */}
        <HomeCarousel />

        {/* Section 2: Popular Games Portal */}
        <section className="space-y-4">
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-primary">
                <Gamepad2 size={14} />
                Popular Games
              </div>
              <h2 className="mt-1 text-xl font-extrabold tracking-tight sm:text-2xl">
                热门游戏专区
              </h2>
            </div>
            <Link
              className="inline-flex items-center gap-1 text-xs font-bold text-muted-foreground transition-colors hover:text-primary sm:text-sm"
              href="/account-section"
            >
              <span>全部游戏大厅</span>
              <ArrowRight size={14} />
            </Link>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {popularGames.map((game) => (
              <div
                key={game.title}
                className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-border bg-card bg-gradient-to-br p-5 transition-all hover:-translate-y-0.5 hover:shadow-xl hover:shadow-black/25 ${game.accentGradient}`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <Link
                      className="relative size-16 shrink-0 overflow-hidden rounded-2xl bg-muted shadow-lg ring-1 ring-white/15 sm:size-[72px]"
                      href={game.href}
                    >
                      <Image
                        alt={game.imageAlt}
                        className={`object-cover transition-transform duration-300 group-hover:scale-105 ${game.imageClassName}`}
                        fill
                        sizes="72px"
                        src={game.imageSrc}
                      />
                    </Link>
                    <div className="min-w-0">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold ${game.badgeTone}`}
                      >
                        {game.badgeIcon}
                        {game.badge}
                      </span>
                      <Link href={game.href}>
                        <h3 className="mt-1.5 text-xl font-black tracking-tight text-foreground transition-colors group-hover:text-primary sm:text-2xl">
                          {game.title}
                        </h3>
                      </Link>
                    </div>
                  </div>

                  <Link
                    className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-primary px-3.5 text-xs font-extrabold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
                    href={game.href}
                  >
                    <span>进入市场</span>
                    <ArrowRight size={14} />
                  </Link>
                </div>

                <p className="mt-3 text-xs leading-6 text-muted-foreground sm:text-sm">
                  {game.description}
                </p>

                <div className="mt-4 flex flex-wrap gap-2 border-t border-border/70 pt-3.5">
                  {game.links.map((item) => (
                    <Link
                      key={item.href + item.label}
                      className="rounded-lg border border-border bg-background/80 px-2.5 py-1.5 text-xs font-bold text-foreground/90 transition-colors hover:border-primary/60 hover:text-primary"
                      href={item.href}
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Section 3: Featured Offers Showcase (8 cards + 3 tabs) */}
        <HomeFeaturedOffers />

        {/* Section 4: Eldorado TradeShield Protection Showcase */}
        <section className="relative overflow-hidden rounded-3xl border border-emerald-500/30 bg-card p-6 sm:p-8 lg:p-10">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_60%_at_10%_0%,rgba(16,185,129,0.14),transparent_65%),radial-gradient(ellipse_50%_50%_at_95%_100%,rgba(255,194,5,0.08),transparent_65%)]"
          />

          <div className="relative space-y-6">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-2xl">
                <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/35 bg-emerald-500/12 px-3 py-1 text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                  <ShieldCheck size={15} />
                  <span>TradeShield 交易护航</span>
                </div>
                <h2 className="mt-3 text-2xl font-black tracking-tight sm:text-3xl">
                  每一笔账号交易，都由闲鱼平台全程担保
                </h2>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  认准官方唯一店铺「567手游店」。先核验编号与实拍截图，再通过闲鱼担保下单，远离私下冒充与货不对板风险。
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-extrabold text-primary-foreground shadow-md shadow-primary/20 transition-colors hover:bg-primary/90"
                  href={SHOP_XIANYU_URL}
                  rel="noreferrer"
                  target="_blank"
                >
                  <span>逛闲鱼官方店铺</span>
                  <ExternalLink size={15} />
                </a>
                <ContactOptionsButton
                  className="h-11 w-auto px-5"
                  label="联系官方客服"
                  variant="outline"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {tradeShieldPillars.map((pillar) => (
                <div
                  key={pillar.title}
                  className="rounded-2xl border border-border/80 bg-background/75 p-4 backdrop-blur-xs"
                >
                  <span className="grid size-10 place-items-center rounded-xl bg-emerald-500/14 text-emerald-600 dark:text-emerald-400">
                    {pillar.icon}
                  </span>
                  <h3 className="mt-3 text-sm font-extrabold text-foreground">
                    {pillar.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-5 text-muted-foreground">
                    {pillar.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
