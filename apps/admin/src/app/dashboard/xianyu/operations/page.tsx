import type { Metadata } from "next";
import { XianyuOperationsView } from "@/features/xianyu/components/xianyu-operations-view";

export const metadata: Metadata = {
  title: "商品历史",
};

export default async function XianyuOperationsPage({
  searchParams,
}: {
  searchParams: Promise<{ accountId?: string; productId?: string }>;
}) {
  const { accountId, productId } = await searchParams;
  return (
    <XianyuOperationsView
      key={productId ?? accountId ?? "empty"}
      accountId={accountId}
    />
  );
}
