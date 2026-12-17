import { notFound } from "next/navigation";
import { DEFAULT_GAME_KEY } from "@wuliuqi/types";
import { AccountEditModal } from "@/components/account-edit-modal";

type Params = Promise<{ id: string }>;
type SearchParams = Promise<{
  game_key?: string | string[];
  mode?: string | string[];
}>;

export default async function Page({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { id } = await params;
  const resolvedSearchParams = await searchParams;
  const rawGameKey = Array.isArray(resolvedSearchParams.game_key)
    ? resolvedSearchParams.game_key[0]
    : resolvedSearchParams.game_key;
  if (rawGameKey !== undefined && rawGameKey !== DEFAULT_GAME_KEY) notFound();
  const rawMode = Array.isArray(resolvedSearchParams.mode)
    ? resolvedSearchParams.mode[0]
    : resolvedSearchParams.mode;
  const mode = rawMode === "view" ? "view" : "edit";
  const accountId = Number(id);

  return (
    <AccountEditModal
      accountId={Number.isSafeInteger(accountId) ? accountId : null}
      mode={mode}
    />
  );
}
