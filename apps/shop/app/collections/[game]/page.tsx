import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BrowseClient } from "@/components/collections/browse-client";
import { ProductCardSkeleton } from "@/components/product-card";
import { BreadcrumbSchema } from "@/components/schema/site-schema";
import { Container } from "@/components/ui/container";
import { Page } from "@/components/ui/page";
import {
  COLLECTIONS_META,
  isCollectionHandle,
  SHOP_CONFIG,
  type CollectionHandle,
} from "@/lib/config";
import { listCollectionAccounts } from "@/lib/server/catalog";
import {
  collectionFilterSearchParams,
  parseCollectionFilterState,
  type CollectionFilterState,
  type ShopSearchParams,
} from "@/lib/shop-filters";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ game: string }>;
  searchParams: Promise<ShopSearchParams>;
};

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { game } = await params;

  if (!isCollectionHandle(game)) {
    return { title: "专区不存在" };
  }

  const meta = COLLECTIONS_META[game];

  return {
    description: meta.description,
    openGraph: {
      description: meta.description,
      title: `${meta.title} | ${SHOP_CONFIG.siteName}`,
      type: "website",
      url: `/collections/${game}`,
    },
    title: meta.title,
  };
}

export default async function CollectionPage({
  params,
  searchParams,
}: PageProps) {
  const { game } = await params;

  if (!isCollectionHandle(game)) {
    notFound();
  }

  const meta = COLLECTIONS_META[game];
  const resolvedSearchParams = await searchParams;
  const filters = parseCollectionFilterState(resolvedSearchParams, game);
  const filterKey = `${game}:${collectionFilterSearchParams(filters, game).toString()}`;

  return (
    <Page>
      <BreadcrumbSchema
        items={[
          { name: SHOP_CONFIG.siteName, path: "/" },
          { name: meta.title, path: `/collections/${game}` },
        ]}
      />
      <Container className="space-y-8">
        <header className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            {meta.eyebrow}
          </p>
          <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">
            {meta.title}
          </h1>
          <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
            {meta.description}
          </p>
        </header>

        <Suspense key={filterKey} fallback={<CollectionGridFallback />}>
          <StreamedCollectionBrowse filters={filters} handle={game} />
        </Suspense>
      </Container>
    </Page>
  );
}

async function StreamedCollectionBrowse({
  filters,
  handle,
}: {
  filters: CollectionFilterState;
  handle: CollectionHandle;
}) {
  const initialResult = await listCollectionAccounts({
    filters,
    handle,
    limit: SHOP_CONFIG.defaultPageSize,
    page: 1,
  });

  return (
    <BrowseClient
      filters={filters}
      handle={handle}
      initialResult={initialResult}
      mode="collection"
    />
  );
}

function CollectionGridFallback() {
  return (
    <div className="space-y-6">
      <div className="h-12 w-full animate-pulse rounded-lg bg-muted/60" />
      <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, index) => (
          <ProductCardSkeleton key={index} />
        ))}
      </div>
    </div>
  );
}
