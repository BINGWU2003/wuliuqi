import { AccountList } from "@/components/account-list";
import { parseAccountListFilterState } from "@/lib/shop-filters";
import type { ShopSearchParams } from "@/lib/shop-filters";
import { GAME_KEY } from "@wuliuqi/types";

export default async function CodmAccountPage({
  searchParams,
}: {
  searchParams: Promise<ShopSearchParams>;
}) {
  const initialFilters = parseAccountListFilterState(
    await searchParams,
    GAME_KEY.codm,
  );

  return (
    <main>
      <AccountList
        gameKey={GAME_KEY.codm}
        heading="CODM 国际服账号市场"
        initialFilters={initialFilters}
      />
    </main>
  );
}
