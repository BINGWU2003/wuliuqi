import { GAME_KEY } from "@wuliuqi/types";
import type { GameKey } from "@wuliuqi/types";
import { SHOP_WECHAT_ID, SHOP_XIANYU_URL } from "./contact";

export const COLLECTION_HANDLES = [
  "all",
  GAME_KEY.codm,
  GAME_KEY.sanguosha,
] as const;

export type CollectionHandle = (typeof COLLECTION_HANDLES)[number];

export interface CollectionMeta {
  handle: CollectionHandle;
  title: string;
  shortTitle: string;
  description: string;
  eyebrow: string;
  gameKey?: GameKey;
  imageSrc?: string;
  imageAlt?: string;
  imageClassName?: string;
}

export const COLLECTIONS_META: Record<CollectionHandle, CollectionMeta> = {
  all: {
    handle: "all",
    title: "全部账号",
    shortTitle: "全部",
    eyebrow: "全站严选在售",
    description: "涵盖 CODM 国际服与三国杀严选实拍账号，支持闲鱼担保交易与售前核验。",
  },
  [GAME_KEY.codm]: {
    handle: GAME_KEY.codm,
    title: "CODM 账号",
    shortTitle: "CODM",
    eyebrow: "Call of Duty: Mobile",
    description: "使命召唤手游国际服实拍账号，按神话皮肤、传说武器与预算快速筛选。",
    gameKey: GAME_KEY.codm,
    imageSrc: "/game-icons/codm-global.png",
    imageAlt: "Call of Duty: Mobile 国际服官方图标",
  },
  [GAME_KEY.sanguosha]: {
    handle: GAME_KEY.sanguosha,
    title: "三国杀账号",
    shortTitle: "三国杀",
    eyebrow: "Sanguosha",
    description: "精选武将皮肤与收藏向三国杀账号，多图实拍展示，购买前可随时核验。",
    gameKey: GAME_KEY.sanguosha,
    imageSrc: "/game-icons/sanguosha.png",
    imageAlt: "三国杀官方图标",
    imageClassName: "object-left",
  },
};

export const GAME_COLLECTIONS: readonly CollectionMeta[] = [
  COLLECTIONS_META[GAME_KEY.codm],
  COLLECTIONS_META[GAME_KEY.sanguosha],
];

export interface NavMenuItem {
  label: string;
  href: string;
  matchPrefix?: string;
}

export const MAIN_NAV_ITEMS: readonly NavMenuItem[] = [
  { label: "全部账号", href: "/collections/all" },
  { label: "CODM", href: "/collections/codm" },
  { label: "三国杀", href: "/collections/sanguosha" },
  { label: "充值计算", href: "/recharge", matchPrefix: "/recharge" },
  { label: "新手指南", href: "/guide", matchPrefix: "/guide" },
];

export const SHOP_CONFIG = {
  siteName: "五六七手游店",
  watermarkText: "© 567手游店",
  siteDescription:
    "五六七手游店专注 CODM 国际服与三国杀严选实拍账号展示、筛选、CP 充值计算与闲鱼担保交易指引。",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") || "http://localhost:3000",
  themeStorageKey: "wuliuqi-shop-theme",
  wechatId: SHOP_WECHAT_ID,
  xianyuUrl: SHOP_XIANYU_URL,
  defaultPageSize: 12,
  homeFeaturedLimit: 8,
  searchTermMaxLength: 80,
} as const;

export function isCollectionHandle(value: string): value is CollectionHandle {
  return (COLLECTION_HANDLES as readonly string[]).includes(value);
}

export function isGameKey(value: string): value is GameKey {
  return value === GAME_KEY.codm || value === GAME_KEY.sanguosha;
}
