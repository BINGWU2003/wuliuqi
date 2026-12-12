import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BrowseClient } from "@/components/collections/browse-client";
import { SearchPageForm } from "@/components/collections/search-page-form";
import { ProductCardSkeleton } from "@/components/product-card";
import { BreadcrumbSchema } from "@/components/schema/site-schema";
import { Container } from "@/components/ui/container";
import { Page } from "@/components/ui/page";
import { GAME_COLLECTIONS, SHOP_CONFIG } from "@/lib/config";
import { listCollectionAccounts } from "@/lib/server/catalog";
import {
  buildCollectionHref,
  collectionFilterSearchParams,
  parseCollectionFilterState,
  type CollectionFilterState,
  type ShopSearchParams,
} from "@/lib/shop-filters";

export const dynamic = "force-dynamic";

type PageProps = {
  searchParams: Promise<ShopSearchParams>;
};

export async function generateMetadata({
  searchParams,
}: PageProps): Promise<Metadata> {
  const resolved = await searchParams;
  const filters = parseCollectionFilterState(resolved, "all");

  return {
    description: filters.keyword
      ? `搜索与「${filters.keyword}」相关的 CODM 与三国杀在售账号`
      : "全站搜索五六七手游店 CODM 与三国杀在售账号编号和标题",
    robots: { follow: true, index: false },
    title: filters.keyword ? `搜索：${filters.keyword}` : "全站搜索",
  };
}

export default async function SearchPage({ searchParams }: PageProps) {
  const resolved = await searchParams;
  const filters = parseCollectionFilterState(resolved, "all");
  const filterKey = collectionFilterSearchParams(filters, "all").toString();

  return (
    <Page>
      <BreadcrumbSchema
        items={[
          { name: SHOP_CONFIG.siteName, path: "/" },
          { name: "搜索", path: "/search" },
        ]}
      />
      <Container className="space-y-8">
        <header className="space-y-4">
          <div className="space-y-1.5">
            <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">
              {filters.keyword ? `搜索「${filters.keyword}」` : "全站搜索"}
            </h1>
            <p className="text-sm text-muted-foreground">
              同时检索 CODM 国际服与三国杀全部在售账号的编号和标题
            </p>
          </div>
          <SearchPageForm key={filters.keyword} filters={filters} />
        </header>

        {!filters.keyword ? (
          <section className="space-y-4 rounded-xl border border-dashed border-border p-8 text-center">
            <p className="text-sm text-muted-foreground">
              请输入账号编号（如 CODM-101）或关键词（如
              神话、传说、武将名）开始搜索，或直接进入游戏专区浏览：
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Link
                className="rounded-full bg-secondary px-4 py-1.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
                href="/collections/all"
              >
                全部账号
              </Link>
              {GAME_COLLECTIONS.map((collection) => (
                <Link
                  key={collection.handle}
                  className="rounded-full bg-secondary px-4 py-1.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
                  href={buildCollectionHref(collection.handle)}
                >
                  {collection.title}
                </Link>
              ))}
            </div>
          </section>
        ) : (
          <Suspense key={filterKey} fallback={<SearchGridFallback />}>
            <StreamedSearchResults filters={filters} />
          </Suspense>
        )}
      </Container>
    </Page>
  );
}

async function StreamedSearchResults({
  filters,
}: {
  filters: CollectionFilterState;
}) {
  const initialResult = await listCollectionAccounts({
    filters,
    handle: "all",
    limit: SHOP_CONFIG.defaultPageSize,
    page: 1,
  });

  return (
    <BrowseClient
      filters={filters}
      handle="all"
      initialResult={initialResult}
      mode="search"
    />
  );
}

function SearchGridFallback() {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: 8 }).map((_, index) => (
        <ProductCardSkeleton key={index} />
      ))}
    </div>
  );
}
