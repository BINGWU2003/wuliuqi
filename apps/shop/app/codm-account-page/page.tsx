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
    <main className="flex flex-col gap-4">
      <AccountList
        compactHeader
        eyebrow="全部在售账号 · CODM"
        gameKey={GAME_KEY.codm}
        heading="CODM 账号列表"
        initialFilters={initialFilters}
      />
    </main>
  );
}
