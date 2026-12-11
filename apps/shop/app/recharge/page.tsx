import type { Metadata } from "next";
import { CodmRechargeCalculator } from "@/components/codm-recharge-calculator";
import { BreadcrumbSchema } from "@/components/schema/site-schema";
import { Container } from "@/components/ui/container";
import { Page } from "@/components/ui/page";
import { SHOP_CONFIG } from "@/lib/config";

export const metadata: Metadata = {
  description:
    "CODM 使命召唤手游国际服 CP 充值计算器，支持普通档位与首充双倍组合最优方案估算。",
  openGraph: {
    description:
      "CODM 使命召唤手游国际服 CP 充值计算器，支持普通档位与首充双倍组合最优方案估算。",
    title: `CODM 充值计算 | ${SHOP_CONFIG.siteName}`,
    type: "website",
    url: "/recharge",
  },
  title: "CODM 充值计算",
};

export default function RechargePage() {
  return (
    <Page>
      <BreadcrumbSchema
        items={[
          { name: SHOP_CONFIG.siteName, path: "/" },
          { name: "充值计算", path: "/recharge" },
        ]}
      />
      <Container>
        <CodmRechargeCalculator />
      </Container>
    </Page>
  );
}
