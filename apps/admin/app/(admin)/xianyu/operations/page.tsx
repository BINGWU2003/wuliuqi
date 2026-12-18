import { Operations } from "@/components/product-operations";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ accountId?: string; productId?: string }>;
}) {
  const { accountId, productId } = await searchParams;
  return (
    <Operations
      key={productId ?? accountId}
      accountId={accountId}
      productId={productId}
    />
  );
}
