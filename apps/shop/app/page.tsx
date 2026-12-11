import type { Metadata } from "next";
import {
  ArrowRight,
  BadgeCheck,
  Camera,
  Headphones,
  ShieldCheck,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { HomeCarousel } from "@/components/home-carousel";
import { ProductCard, ProductCardSkeleton } from "@/components/product-card";
import { Container } from "@/components/ui/container";
import { Page } from "@/components/ui/page";
import { Sections } from "@/components/ui/sections";
import { GAME_COLLECTIONS, SHOP_CONFIG } from "@/lib/config";
import {
  getFeaturedAccounts,
  getGameAccountCounts,
  getHomeCarouselItems,
} from "@/lib/server/catalog";
import { buildCollectionHref } from "@/lib/shop-filters";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  description: SHOP_CONFIG.siteDescription,
  openGraph: {
    description: SHOP_CONFIG.siteDescription,
    title: `${SHOP_CONFIG.siteName} — 严选实拍手游账号`,
    type: "website",
    url: "/",
  },
  title: `${SHOP_CONFIG.siteName} — 严选实拍手游账号`,
};

const TRUST_HIGHLIGHTS = [
  { icon: ShieldCheck, label: "闲鱼担保交易" },
  { icon: Camera, label: "多图实拍展示" },
  { icon: BadgeCheck, label: "购前核验编号与价格" },
  { icon: Headphones, label: "一对一售前答疑" },
] as const;

export default async function HomePage() {
  const carouselItems = await getHomeCarouselItems();

  return (
    <Page className="pt-5 lg:pt-8">
      <Container>
        <Sections>
          <div className="space-y-5">
            <HomeCarousel items={carouselItems} />
            <TrustStrip />
          </div>

          <section aria-label="游戏专区入口" className="space-y-4">
            <div className="flex items-end justify-between gap-4">
              <h2 className="text-xl font-medium tracking-tight sm:text-2xl">
                按游戏浏览
              </h2>
              <Link
                className="inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
                href="/collections/all"
              >
                全部账号
                <ArrowRight className="size-4" />
              </Link>
            </div>
            <Suspense fallback={<GameCollectionsFallback />}>
              <GameCollectionsSection />
            </Suspense>
          </section>

          <section aria-label="最新上架账号" className="space-y-5">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="text-xl font-medium tracking-tight sm:text-2xl">
                  最新上架
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  严选在售实拍账号，点击即可查看完整截图与详细属性
                </p>
              </div>
              <Link
                className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-foreground underline-offset-4 hover:underline"
                href="/collections/all"
              >
                查看全部
                <ArrowRight className="size-4" />
              </Link>
            </div>

            <Suspense fallback={<FeaturedAccountsFallback />}>
              <FeaturedAccountsGrid />
            </Suspense>
          </section>
        </Sections>
      </Container>
    </Page>
  );
}

function TrustStrip() {
  return (
    <div
      aria-label="交易保障"
      className="grid grid-cols-2 gap-x-4 gap-y-2.5 border-y border-border/70 py-3.5 text-xs text-muted-foreground sm:flex sm:flex-wrap sm:items-center sm:justify-between sm:text-sm"
    >
      {TRUST_HIGHLIGHTS.map(({ icon: Icon, label }) => (
        <div key={label} className="flex min-w-0 items-center gap-2">
          <Icon className="size-4 shrink-0 text-foreground/75" />
          <span className="truncate">{label}</span>
        </div>
      ))}
    </div>
  );
}

async function GameCollectionsSection() {
  const counts = await getGameAccountCounts().catch(() => null);

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {GAME_COLLECTIONS.map((collection) => {
        const count =
          collection.gameKey && counts ? counts[collection.gameKey] : null;

        return (
          <Link
            key={collection.handle}
            className="group flex items-center gap-4 rounded-xl bg-muted/65 p-5 transition-colors hover:bg-muted"
            href={buildCollectionHref(collection.handle)}
          >
            {collection.imageSrc ? (
              <div className="relative size-14 shrink-0 overflow-hidden rounded-xl bg-background shadow-xs ring-1 ring-black/5 sm:size-16">
                <Image
                  alt={collection.imageAlt ?? collection.title}
                  className={`object-cover transition-transform duration-300 group-hover:scale-105 ${collection.imageClassName ?? "object-center"}`}
                  fill
                  sizes="64px"
                  src={collection.imageSrc}
                />
              </div>
            ) : null}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="truncate text-base font-medium text-foreground sm:text-lg">
                  {collection.title}
                </span>
                {count !== null ? (
                  <span className="shrink-0 rounded-full bg-background px-2 py-0.5 font-mono text-xs text-muted-foreground">
                    {count}
                  </span>
                ) : null}
              </div>
              <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground sm:text-sm">
                {collection.description}
              </p>
            </div>
            <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-foreground" />
          </Link>
        );
      })}
    </div>
  );
}

function GameCollectionsFallback() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {[0, 1].map((index) => (
        <div
          key={index}
          className="h-24 animate-pulse rounded-xl bg-muted/65 sm:h-28"
        />
      ))}
    </div>
  );
}

async function FeaturedAccountsGrid() {
  const { list, total } = await getFeaturedAccounts(
    SHOP_CONFIG.homeFeaturedLimit,
  );

  if (list.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border px-6 py-16 text-center text-sm text-muted-foreground">
        暂无在售账号，稍后再来看看
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4">
        {list.map((account, index) => (
          <ProductCard
            key={`${account.gameKey}-${account.id}`}
            account={account}
            eager={index < 4}
          />
        ))}
      </div>
      {total > list.length ? (
        <div className="flex justify-center">
          <Link
            className="inline-flex h-11 items-center gap-2 rounded-lg border border-border bg-background px-6 text-sm font-medium text-foreground transition-colors hover:bg-accent"
            href="/collections/all"
          >
            浏览全部 {total} 个在售账号
            <ArrowRight className="size-4" />
          </Link>
        </div>
      ) : null}
    </div>
  );
}

function FeaturedAccountsFallback() {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: SHOP_CONFIG.homeFeaturedLimit }).map((_, index) => (
        <ProductCardSkeleton key={index} />
      ))}
    </div>
  );
}
