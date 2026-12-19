import type { Pagination } from "./api";
import type { AccountAttributeValue, AccountAttributes } from "./attribute";
import type { GameKey } from "./game";

type ConstValue<T extends Record<string, string | number>> = T[keyof T];

export const ACCOUNT_STATUS = {
  listed: 1,
  unlisted: 2,
  sold: 3,
} as const;
export type AccountStatus = ConstValue<typeof ACCOUNT_STATUS>;
export type AccountWritableStatus =
  | typeof ACCOUNT_STATUS.listed
  | typeof ACCOUNT_STATUS.unlisted;
export const ACCOUNT_STATUS_VALUES = [
  ACCOUNT_STATUS.listed,
  ACCOUNT_STATUS.unlisted,
  ACCOUNT_STATUS.sold,
] as const;
export const ACCOUNT_WRITABLE_STATUS_VALUES = [
  ACCOUNT_STATUS.listed,
  ACCOUNT_STATUS.unlisted,
] as const;
export const ACCOUNT_STATUS_LABELS: Record<AccountStatus, string> = {
  [ACCOUNT_STATUS.listed]: "在售",
  [ACCOUNT_STATUS.unlisted]: "下架",
  [ACCOUNT_STATUS.sold]: "已售",
};

export const XIANYU_REMOTE_STATUS = {
  draft: 21,
  listed: 22,
  soldOut: 23,
  unlisted: 31,
  sold: 33,
  autoUnlisted: 36,
  deleted: -1,
} as const;
export type XianyuRemoteStatus = ConstValue<typeof XIANYU_REMOTE_STATUS>;
export const XIANYU_REMOTE_STATUS_LABELS: Record<number, string> = {
  [XIANYU_REMOTE_STATUS.draft]: "待发布",
  [XIANYU_REMOTE_STATUS.listed]: "销售中",
  [XIANYU_REMOTE_STATUS.soldOut]: "已售罄",
  [XIANYU_REMOTE_STATUS.unlisted]: "手动下架",
  [XIANYU_REMOTE_STATUS.sold]: "售出下架",
  [XIANYU_REMOTE_STATUS.autoUnlisted]: "自动下架",
  [XIANYU_REMOTE_STATUS.deleted]: "已删除",
};

export const XIANYU_SYNC_STATE = {
  synced: "synced",
  verifying: "verifying",
  failed: "failed",
} as const;
export type XianyuSyncState = ConstValue<typeof XIANYU_SYNC_STATE>;
export const XIANYU_SYNC_STATE_VALUES = [
  XIANYU_SYNC_STATE.synced,
  XIANYU_SYNC_STATE.verifying,
  XIANYU_SYNC_STATE.failed,
] as const;

export const PRODUCT_VIEW_TAB = {
  all: "all",
  listed: "listed",
  shop: "shop",
  pendingShop: "pending_shop",
  offline: "offline",
  sold: "sold",
  ignored: "ignored",
} as const;
export type ProductViewTab = ConstValue<typeof PRODUCT_VIEW_TAB>;
export const PRODUCT_VIEW_TAB_VALUES = [
  PRODUCT_VIEW_TAB.all,
  PRODUCT_VIEW_TAB.listed,
  PRODUCT_VIEW_TAB.shop,
  PRODUCT_VIEW_TAB.pendingShop,
  PRODUCT_VIEW_TAB.offline,
  PRODUCT_VIEW_TAB.sold,
  PRODUCT_VIEW_TAB.ignored,
] as const;

export const ACCOUNT_SORT = {
  latest: "latest",
  priceAsc: "price_asc",
  priceDesc: "price_desc",
} as const;
export const ACCOUNT_SORT_VALUES = [
  ACCOUNT_SORT.latest,
  ACCOUNT_SORT.priceAsc,
  ACCOUNT_SORT.priceDesc,
] as const;
export type AccountSort = (typeof ACCOUNT_SORT_VALUES)[number];

export interface ShopAccount {
  id: number;
  gameKey: GameKey;
  serialNumber: string;
  images: string[];
  attributes: AccountAttributes;
  attributeValues: AccountAttributeValue[];
  price: number;
  title: string;
  description: string;
  xianyuUrl: string;
  visibleInShop?: boolean;
  email: string;
  status: AccountStatus;
  createdAt?: string;
  updatedAt?: string;
}

export type PublicShopAccount = Omit<ShopAccount, "email">;

export interface ShopAccountListResult {
  list: PublicShopAccount[];
  pagination: Pagination;
  gameKey: GameKey;
  keyword?: string;
  priceRange?: {
    minPrice?: number;
    maxPrice?: number;
  };
}

export interface ShopHomeAccountListResult {
  list: PublicShopAccount[];
  nextCursor?: string;
}

export interface AdminAccount extends Omit<ShopAccount, "serialNumber"> {
  productId: string;
  itemId: string | null;
  shopId: string;
  shopName: string;
  productStatus?: number;
  saleId?: string | null;
  saleSource?: string | null;
  confirmedAt?: string | null;
  review?: string | null;
  protection?: string | null;
  originalPrice?: number | null;
  remark?: string | null;
  itemBizType?: number | null;
  specType?: number | null;
  remoteStatus: number;
  publishStatus: number | null;
  stock: number;
  snapshotId?: string | null;
  remoteUpdateTime: number;
  syncState: XianyuSyncState;
  syncMessage: string | null;
  lastSyncedAt: string;
  showInShop: boolean;
  ignored: boolean;
  serialNumber: string | null;
  costPrice: number;
  costKnown?: boolean;
  operationId?: string | null;
  hiddenReason?: string | null;
  soldPrice?: number;
  soldAt?: string;
  profit?: number;
  needsSoldPrice: boolean;
  canDeleteRemote: boolean;
}

export interface AdminAccountTabCounts {
  all: number;
  listed: number;
  shop: number;
  pendingShop: number;
  offline: number;
  sold: number;
  ignored: number;
}

export interface AdminAccountListResult {
  list: AdminAccount[];
  pagination: Pagination;
  tabCounts: AdminAccountTabCounts;
  gameKey: GameKey;
  keyword?: string;
  priceRange?: {
    minPrice?: number;
    maxPrice?: number;
  };
}

export interface AdminAccountStatisticsStatus {
  status: number;
  label: string;
  count: number;
  totalValue: number;
  totalCost: number;
  totalRevenue: number;
}

export interface AdminAccountStatistics {
  summary: {
    totalCount: number;
    listedCount: number;
    unlistedCount: number;
    soldCount: number;
    shopVisibleCount: number;
    pendingSoldPriceCount: number;
    pendingTimeCount: number;
    pendingCostCount: number;
    todayRevenue: number;
    monthRevenue: number;
    totalValue: number;
    totalCost: number;
    listedValue: number;
    listedCost: number;
    unlistedValue: number;
    unlistedCost: number;
    soldValue: number;
    soldRevenue: number;
    soldCost: number;
    soldProfit: number;
    availableValue: number;
    availableCost: number;
    availableEstimatedProfit: number;
  };
  statusBreakdown: AdminAccountStatisticsStatus[];
}
