import { HomeAccountFeed } from "@/components/home-account-feed";
import { HomeOverviewSection } from "@/components/home-overview-section";
import { parseHomeFilterState } from "@/lib/shop-filters";
import type { ShopSearchParams } from "@/lib/shop-filters";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<ShopSearchParams>;
}) {
  const initialFilters = parseHomeFilterState(await searchParams);

  return (
    <main className="flex flex-col gap-4">
      <HomeOverviewSection initialFilters={initialFilters} />
      <HomeAccountFeed initialFilters={initialFilters} />
    </main>
  );
}
