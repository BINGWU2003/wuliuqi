import {
  ACCOUNT_STATUS,
  ACCOUNT_STATUS_LABELS,
  GAME_KEY,
} from "@wuliuqi/types";
import type {
  AccountStatus,
  GameKey,
  PublicShopAccount,
} from "@wuliuqi/types";

export type HighlightTone = "mythic" | "legendary" | "default";

export interface AccountHighlight {
  label: string;
  tone: HighlightTone;
}

export function formatPrice(price: number) {
  return new Intl.NumberFormat("zh-CN", {
    maximumFractionDigits: 0,
    style: "currency",
    currency: "CNY",
  }).format(price);
}

export function formatDate(date?: string) {
  if (!date) {
    return "-";
  }

  return new Date(date).toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function getGameLabel(gameKey: GameKey) {
  return gameKey === GAME_KEY.sanguosha ? "三国杀" : "CODM";
}

export function getAccountName(account: Pick<PublicShopAccount, "serialNumber" | "title">) {
  return `[${account.serialNumber}] ${account.title}`;
}

export function getAccountHighlights(
  account: PublicShopAccount,
  limit = 2,
): AccountHighlight[] {
  if (account.gameKey === GAME_KEY.codm) {
    const highlights: AccountHighlight[] = [];
    const mythic = account.attributes.mythic_skins;
    const legendary = account.attributes.legendary_skins;

    if (typeof mythic === "number" && Number.isFinite(mythic) && mythic > 0) {
      highlights.push({ label: `${mythic} 神话`, tone: "mythic" });
    }

    if (
      typeof legendary === "number" &&
      Number.isFinite(legendary) &&
      legendary > 0
    ) {
      highlights.push({ label: `${legendary} 传说`, tone: "legendary" });
    }

    if (highlights.length > 0) {
      return highlights.slice(0, limit);
    }
  }

  return account.attributeValues
    .filter((attribute) => attribute.displayValue)
    .slice(0, limit)
    .map((attribute) => ({
      label: `${attribute.label} ${attribute.displayValue}`,
      tone: "default" as const,
    }));
}

export function getStatusLabel(status: AccountStatus) {
  if (status === ACCOUNT_STATUS.listed) {
    return "在售";
  }

  return status === ACCOUNT_STATUS.sold
    ? ACCOUNT_STATUS_LABELS[ACCOUNT_STATUS.sold]
    : ACCOUNT_STATUS_LABELS[ACCOUNT_STATUS.unlisted];
}

export function buildAccountInquiryText(
  account: Pick<PublicShopAccount, "gameKey" | "price" | "serialNumber" | "title">,
) {
  return `你好，我想咨询五六七手游店的${getGameLabel(account.gameKey)}账号：${account.serialNumber}（${account.title}），标价 ${formatPrice(account.price)}，请问还在吗？`;
}
