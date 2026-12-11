import { CodmRechargeCalculator } from "@/components/codm-recharge-calculator";
import { GameMarketHeader } from "@/components/game-market-header";
import { GAME_KEY } from "@wuliuqi/types";

export default function RechargeSectionPage() {
  return (
    <div className="flex flex-col">
      <GameMarketHeader activeTab="recharge" gameKey={GAME_KEY.codm} />
      <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-7">
        <CodmRechargeCalculator />
      </div>
    </div>
  );
}
