import type { syncDetails } from "@wuliuqi/domain";
import {
  ACCOUNT_STATUS,
  XIANYU_REMOTE_STATUS,
  type AdminAccount,
} from "@wuliuqi/types";

export type SyncRow = Awaited<ReturnType<typeof syncDetails>>["list"][number];
export type DetailView = Parameters<typeof syncDetails>[0];

const actions = {
  stock: { label: "修改库存", icon: "package" },
  sale: { label: "补录成交信息", icon: "currencyYen" },
  urgent: { label: "立即下架", icon: "arrowDown" },
  review: { label: "确认成交状态", icon: "checks" },
  sync: { label: "立即同步", icon: "refresh" },
} as const;

export type ProductAction = keyof typeof actions;

export function productAction(row: SyncRow) {
  if (row.kind === "task") return null;
  const id = Number(row.localId);
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  const key = row.kind === "verifying" ? "sync" : row.id.split("/")[0];
  const type = key === "history" ? "review" : key === "invalid" ? "sync" : key;
  if (!type || !Object.hasOwn(actions, type)) return null;
  const action = type as ProductAction;
  return { id, action, ...actions[action] };
}

export function checkAction(
  action: ProductAction,
  item: Pick<
    AdminAccount,
    | "saleId"
    | "review"
    | "soldAt"
    | "soldPrice"
    | "remoteStatus"
    | "stock"
    | "syncState"
    | "protection"
  >,
) {
  const listed = item.remoteStatus === XIANYU_REMOTE_STATUS.listed;
  if (action === "stock" || action === "urgent") {
    if (item.syncState === "verifying")
      return "上次操作仍在等待闲鱼确认，请稍后再试";
    if (item.protection) return "商品受保护，请先同步闲鱼状态";
  }
  if (action === "stock" && item.saleId) return "商品已成交，请先处理下架提醒";
  if (
    (action === "stock" && (!listed || item.stock <= 1)) ||
    (action === "urgent" && (!listed || !item.saleId)) ||
    (action === "sale" &&
      (!item.saleId || (item.soldAt && item.soldPrice != null))) ||
    (action === "review" && (item.saleId || !item.review))
  )
    return "商品状态已变化，请查看最新提醒";
}

export function remoteChange(
  item: Pick<AdminAccount, "updatedAt" | "remoteUpdateTime">,
  change: { action: "stock"; stock: number } | { action: "urgent" },
) {
  return {
    version: item.updatedAt,
    expectedRemoteUpdateTime: item.remoteUpdateTime,
    ...(change.action === "stock"
      ? { merchant: { stock: change.stock } }
      : { status: ACCOUNT_STATUS.unlisted }),
  };
}
