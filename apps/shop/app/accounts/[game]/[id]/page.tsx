import type { Metadata } from "next";
import { ACCOUNT_STATUS, type GameKey } from "@wuliuqi/types";
import { ArrowRight, ChevronRight } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AccountDetailClient } from "@/components/account-detail/account-detail-client";
import { RecentlyViewedSection } from "@/components/account-detail/recently-viewed-section";
import { ProductCard, ProductCardSkeleton } from "@/components/product-card";
import { BreadcrumbSchema } from "@/components/schema/site-schema";
import { Container } from "@/components/ui/container";
import { Page } from "@/components/ui/page";
import { Sections } from "@/components/ui/sections";
import {
  formatPrice,
  getAccountName,
  getGameLabel,
} from "@/lib/account-display";
import { COLLECTIONS_META, isGameKey, SHOP_CONFIG } from "@/lib/config";
import {
  getPublicAccountById,
  getRelatedAccounts,
} from "@/lib/server/catalog";
import { buildAccountHref, buildCollectionHref } from "@/lib/shop-filters";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ game: string; id: string }>;
};

function parsePositiveId(raw: string): number | null {
  if (!/^\d+$/.test(raw)) {
    return null;
  }

  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { game, id: rawId } = await params;
  const id = parsePositiveId(rawId);

  if (!isGameKey(game) || !id) {
    return { title: "账号不存在" };
  }

  const account = await getPublicAccountById(game, id);

  if (!account) {
    return { title: "账号不存在" };
  }

  const title = getAccountName(account);
  const description = `${getGameLabel(account.gameKey)}严选实拍账号 ${account.serialNumber}，售价 ${formatPrice(account.price)}，支持闲鱼担保交易与售前核验。`;
  const firstImage = account.images[0];

  return {
    description,
    openGraph: {
      description,
      ...(firstImage ? { images: [{ url: firstImage }] } : {}),
      title: `${title} | ${SHOP_CONFIG.siteName}`,
      type: "website",
      url: buildAccountHref(account.gameKey, account.id),
    },
    title,
  };
}

export default async function AccountDetailPage({ params }: PageProps) {
  const { game, id: rawId } = await params;
  const id = parsePositiveId(rawId);

  if (!isGameKey(game) || !id) {
    notFound();
  }

  const account = await getPublicAccountById(game, id);

  if (!account) {
    notFound();
  }

  const collectionMeta = COLLECTIONS_META[game];
  const productSchema = {
    "@context": "https://schema.org",
    "@type": "Product",
    description: `${getGameLabel(account.gameKey)} 严选账号 ${account.serialNumber}`,
    image: account.images.slice(0, 6),
    name: account.title,
    offers: {
      "@type": "Offer",
      availability:
        account.status === ACCOUNT_STATUS.listed
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
      price: account.price,
      priceCurrency: "CNY",
      url: `${SHOP_CONFIG.siteUrl}${buildAccountHref(account.gameKey, account.id)}`,
    },
    sku: account.serialNumber,
  };

  return (
    <Page className="pt-4 lg:pt-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productSchema) }}
      />
      <BreadcrumbSchema
        items={[
          { name: SHOP_CONFIG.siteName, path: "/" },
          {
            name: collectionMeta.title,
            path: buildCollectionHref(collectionMeta.handle),
          },
          {
            name: account.serialNumber,
            path: buildAccountHref(account.gameKey, account.id),
          },
        ]}
      />

      <Container>
        <Sections className="gap-12">
          <div className="space-y-5">
            <nav
              aria-label="面包屑导航"
              className="flex items-center gap-1.5 overflow-x-auto text-xs text-muted-foreground scrollbar-hide"
            >
              <Link className="shrink-0 hover:text-foreground" href="/">
                首页
              </Link>
              <ChevronRight className="size-3.5 shrink-0" />
              <Link
                className="shrink-0 hover:text-foreground"
                href={buildCollectionHref(collectionMeta.handle)}
              >
                {collectionMeta.title}
              </Link>
              <ChevronRight className="size-3.5 shrink-0" />
              <span className="truncate font-mono text-foreground">
                {account.serialNumber}
              </span>
            </nav>

            <AccountDetailClient account={account} />
          </div>

          <Suspense fallback={<RelatedAccountsFallback />}>
            <RelatedAccountsSection
              excludeId={account.id}
              gameKey={account.gameKey}
            />
          </Suspense>

          <RecentlyViewedSection
            excludeGameKey={account.gameKey}
            excludeId={account.id}
          />
        </Sections>
      </Container>
    </Page>
  );
}

async function RelatedAccountsSection({
  excludeId,
  gameKey,
}: {
  excludeId: number;
  gameKey: GameKey;
}) {
  const related = await getRelatedAccounts(gameKey, excludeId, 4);

  if (related.length === 0) {
    return null;
  }

  const meta = COLLECTIONS_META[gameKey];

  return (
    <section
      aria-label="同游戏推荐"
      className="space-y-5 border-t border-border/70 pt-10"
    >
      <div className="flex items-end justify-between gap-4">
        <h2 className="text-xl font-medium tracking-tight sm:text-2xl">
          更多{meta.shortTitle}在售账号
        </h2>
        <Link
          className="inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
          href={buildCollectionHref(meta.handle)}
        >
          查看全部
          <ArrowRight className="size-4" />
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4">
        {related.map((item) => (
          <ProductCard key={`${item.gameKey}-${item.id}`} account={item} />
        ))}
      </div>
    </section>
  );
}

function RelatedAccountsFallback() {
  return (
    <div className="space-y-5 border-t border-border/70 pt-10">
      <div className="h-7 w-40 animate-pulse rounded bg-muted" />
      <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <ProductCardSkeleton key={index} />
        ))}
      </div>
    </div>
  );
}
