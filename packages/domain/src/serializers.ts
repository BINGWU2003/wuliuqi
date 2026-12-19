import type { Prisma } from "@prisma/client";
import {
  ACCOUNT_STATUS,
  DEFAULT_GAME_KEY,
  XIANYU_REMOTE_STATUS,
  XIANYU_REMOTE_STATUS_LABELS,
  XIANYU_SYNC_STATE,
} from "@wuliuqi/types";
import type {
  AccountAttributePrimitive,
  AccountAttributeValue,
  AccountAttributes,
  AccountStatus,
  AdminAccount,
  AdminEmail,
  AdminEmailPostfix,
  Carousel,
  CarouselItem,
  EmailBindStatus,
  GameAttributeDefinition,
  GameAttributeOption,
  GameAttributeType,
  GameKey,
  ShopAccount,
  XianyuSyncState,
} from "@wuliuqi/types";

export type ProductRecord = {
  id: bigint;
  productId: string;
  itemId: string | null;
  shopId: string;
  shop?: { id: string; name: string; username: string; valid: boolean } | null;
  title: string;
  description: string;
  images: Prisma.JsonValue;
  price: Prisma.Decimal;
  xianyuUrl: string | null;
  remoteStatus: number;
  publishStatus: number | null;
  snapshotId?: string | null;
  stock: number;
  remoteUpdateTime: bigint;
  syncState: string;
  syncMessage: string | null;
  syncExpected?: unknown;
  lastSyncedAt: Date;
  showInShop: boolean;
  ignored: boolean;
  serialNumber: string | null;
  attributes: Prisma.JsonValue;
  costPrice: Prisma.Decimal | null;
  saleId?: string | null;
  saleSource?: string | null;
  confirmedAt?: Date | null;
  saleCost?: Prisma.Decimal | null;
  visibleInShop?: boolean;
  review?: string | null;
  protection?: string | null;
  remark?: string | null;
  originalPrice?: Prisma.Decimal | null;
  itemBizType?: number | null;
  specType?: number | null;
  soldPrice: Prisma.Decimal | null;
  soldAt: Date | null;
  email: string | null;
  createdAt: Date;
  updatedAt: Date;
};

type GameAttributeDefinitionRecord = {
  id: bigint;
  gameKey: string;
  attrKey: string;
  label: string;
  type: string;
  unit: string | null;
  options: Prisma.JsonValue;
  enabled: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
};

type CarouselRecord = {
  id: bigint;
  name: string;
  items: Prisma.JsonValue;
  createdAt: Date;
  updatedAt: Date;
};

type EmailRecord = {
  id: bigint;
  prefix: string;
  postfix: string;
  bindStatus: number;
  boundAccountId?: bigint | number | null;
  boundAccountSerialNumber?: string;
  createdAt: Date;
  updatedAt: Date;
};

type EmailPostfixRecord = {
  id: bigint;
  gameKey: string;
  postfix: string;
  enabled: boolean;
  sortOrder: number;
  usageCount?: number;
  createdAt: Date;
  updatedAt: Date;
};

export function deriveAccountStatus(
  remoteStatus: number,
  soldAt: Date | null,
): AccountStatus {
  if (remoteStatus === XIANYU_REMOTE_STATUS.sold || soldAt !== null) {
    return ACCOUNT_STATUS.sold;
  }
  if (remoteStatus === XIANYU_REMOTE_STATUS.listed) {
    return ACCOUNT_STATUS.listed;
  }
  return ACCOUNT_STATUS.unlisted;
}

export function canDeleteRemoteDraft(
  remoteStatus: number,
  publishStatus: number | null,
): boolean {
  return (
    remoteStatus === XIANYU_REMOTE_STATUS.draft &&
    (publishStatus === 1 || publishStatus === 2)
  );
}

function bigintToNumber(value: bigint): number {
  const numberValue = Number(value);

  if (!Number.isSafeInteger(numberValue)) {
    throw new Error("数据库 ID 超出 JavaScript 安全整数范围");
  }

  return numberValue;
}

function toIsoString(value?: Date | null): string | undefined {
  return value ? value.toISOString() : undefined;
}

export function normalizeImages(value: Prisma.JsonValue | null): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter((item): item is string => typeof item === "string");
}

export function normalizeAccountAttributes(
  value: Prisma.JsonValue | null,
): AccountAttributes {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  const attributes: AccountAttributes = {};

  for (const [key, rawValue] of Object.entries(value)) {
    if (typeof rawValue === "number" || typeof rawValue === "string") {
      attributes[key] = rawValue;
    }
  }

  return attributes;
}

function normalizeCarouselItems(value: Prisma.JsonValue): CarouselItem[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const items: CarouselItem[] = [];

  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      continue;
    }

    const record = item as Record<string, unknown>;
    const sortOrder = Number(record.sort_order ?? record.sortOrder ?? 0);
    const url = typeof record.url === "string" ? record.url : "";
    const linkUrl =
      typeof record.link_url === "string"
        ? record.link_url
        : typeof record.linkUrl === "string"
          ? record.linkUrl
          : undefined;

    if (!url) {
      continue;
    }

    items.push(
      linkUrl === undefined ? { sortOrder, url } : { sortOrder, url, linkUrl },
    );
  }

  return items.sort((a, b) => a.sortOrder - b.sortOrder);
}

function normalizeAttributeOptions(
  value: Prisma.JsonValue,
): GameAttributeOption[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const options: GameAttributeOption[] = [];

  for (const option of value) {
    if (!option || typeof option !== "object" || Array.isArray(option)) {
      continue;
    }

    const record = option as Record<string, unknown>;
    const label = typeof record.label === "string" ? record.label : "";
    const optionValue = typeof record.value === "string" ? record.value : "";

    if (label && optionValue) {
      options.push({ label, value: optionValue });
    }
  }

  return options;
}

function attributeType(value: string): GameAttributeType {
  return value === "select" ? "select" : "number";
}

function displayAttributeValue(
  value: AccountAttributePrimitive,
  definition: GameAttributeDefinition,
) {
  if (definition.type === "select") {
    return (
      definition.options.find((option) => option.value === value)?.label ??
      String(value)
    );
  }

  return `${value}${definition.unit ? ` ${definition.unit}` : ""}`;
}

export function serializeGameAttributeDefinition(
  definition: GameAttributeDefinitionRecord,
  usageCount?: number,
): GameAttributeDefinition {
  return {
    id: bigintToNumber(definition.id),
    gameKey: definition.gameKey,
    attrKey: definition.attrKey,
    label: definition.label,
    type: attributeType(definition.type),
    unit: definition.unit ?? undefined,
    options: normalizeAttributeOptions(definition.options),
    enabled: definition.enabled,
    sortOrder: definition.sortOrder,
    createdAt: toIsoString(definition.createdAt),
    updatedAt: toIsoString(definition.updatedAt),
    deletedAt: toIsoString(definition.deletedAt),
    usageCount,
  };
}

function serializeAccountAttributeValues(
  attributes: AccountAttributes,
  definitions: GameAttributeDefinition[],
): AccountAttributeValue[] {
  return definitions
    .flatMap((definition) => {
      const value = attributes[definition.attrKey];

      if (value === undefined || value === "") {
        return [];
      }

      return [
        {
          key: definition.attrKey,
          label: definition.label,
          type: definition.type,
          enabled: definition.enabled,
          value,
          displayValue: displayAttributeValue(value, definition),
          unit: definition.unit,
          sortOrder: definition.sortOrder,
        },
      ];
    })
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

function normalizeSyncState(value: string): XianyuSyncState {
  if (
    value === XIANYU_SYNC_STATE.verifying ||
    value === XIANYU_SYNC_STATE.failed
  ) {
    return value;
  }
  return XIANYU_SYNC_STATE.synced;
}

export function serializeShopAccount(
  product: ProductRecord,
  definitions: GameAttributeDefinition[] = [],
  gameKey: GameKey = DEFAULT_GAME_KEY,
): ShopAccount {
  const attributes = normalizeAccountAttributes(product.attributes);
  const status = deriveAccountStatus(
    product.remoteStatus,
    product.confirmedAt ?? product.soldAt,
  );

  return {
    id: bigintToNumber(product.id),
    gameKey,
    serialNumber: product.serialNumber ?? `#${product.id.toString()}`,
    images: normalizeImages(product.images),
    attributes,
    attributeValues: serializeAccountAttributeValues(attributes, definitions),
    price: Number(product.price),
    title: product.title,
    description: product.description,
    visibleInShop: product.visibleInShop,
    xianyuUrl: product.visibleInShop ? (product.xianyuUrl ?? "") : "",
    email: product.email ?? "",
    status,
    createdAt: toIsoString(product.createdAt),
    updatedAt: toIsoString(product.updatedAt),
  };
}

export function serializeAdminProduct(
  product: ProductRecord,
  definitions: GameAttributeDefinition[] = [],
  gameKey: GameKey = DEFAULT_GAME_KEY,
): AdminAccount {
  const attributes = normalizeAccountAttributes(product.attributes);
  const status = deriveAccountStatus(
    product.remoteStatus,
    product.confirmedAt ?? product.soldAt,
  );
  const costPrice = Number(product.costPrice);
  const soldPrice =
    product.soldPrice === null || product.soldPrice === undefined
      ? undefined
      : Number(product.soldPrice);
  const profit =
    soldPrice === undefined || product.saleCost == null
      ? undefined
      : Number((soldPrice - Number(product.saleCost ?? costPrice)).toFixed(2));

  return {
    id: bigintToNumber(product.id),
    gameKey,
    productId: product.productId,
    itemId: product.itemId,
    shopId: product.shopId,
    shopName: product.shop?.name ?? product.shop?.username ?? product.shopId,
    operationId:
      (product.syncExpected as { requestId?: string } | null)?.requestId ??
      null,
    hiddenReason: product.visibleInShop
      ? null
      : product.saleId
        ? "已成交"
        : product.ignored
          ? "已忽略"
          : !product.showInShop
            ? "未允许展示"
            : product.review === "history"
              ? "历史成交待核实"
              : product.protection
                ? "镜像待核实"
                : product.remoteStatus !== XIANYU_REMOTE_STATUS.listed
                  ? `闲鱼${XIANYU_REMOTE_STATUS_LABELS[product.remoteStatus] ?? `状态未知（${product.remoteStatus}）`}`
                  : product.publishStatus !== 3
                    ? "尚未发布"
                    : !product.stock
                      ? "无库存"
                      : "刊登或操作待核实",
    productStatus: product.remoteStatus,
    visibleInShop: product.visibleInShop,
    saleId: product.saleId,
    saleSource: product.saleSource,
    confirmedAt: product.confirmedAt?.toISOString() ?? null,
    review: product.review,
    protection: product.protection,
    remark: product.remark,
    originalPrice:
      product.originalPrice == null ? null : Number(product.originalPrice),
    specType: product.specType,
    itemBizType: product.itemBizType,
    remoteStatus: product.remoteStatus,
    publishStatus: product.publishStatus,
    stock: product.stock,
    snapshotId: product.snapshotId,
    remoteUpdateTime: Number(product.remoteUpdateTime),
    syncState: normalizeSyncState(product.syncState),
    syncMessage: product.syncMessage,
    lastSyncedAt: product.lastSyncedAt.toISOString(),
    showInShop: product.showInShop,
    ignored: product.ignored,
    serialNumber: product.serialNumber,
    images: normalizeImages(product.images),
    attributes,
    attributeValues: serializeAccountAttributeValues(attributes, definitions),
    price: Number(product.price),
    title: product.title,
    description: product.description,
    xianyuUrl: product.xianyuUrl ?? "",
    email: product.email ?? "",
    status,
    costPrice,
    costKnown: product.costPrice != null,
    ...(soldPrice === undefined ? {} : { soldPrice }),
    ...(product.soldAt ? { soldAt: toIsoString(product.soldAt) } : {}),
    ...(profit === undefined ? {} : { profit }),
    needsSoldPrice: !!product.saleId && soldPrice === undefined,
    canDeleteRemote:
      !product.saleId &&
      canDeleteRemoteDraft(product.remoteStatus, product.publishStatus),
    createdAt: toIsoString(product.createdAt),
    updatedAt: toIsoString(product.updatedAt),
  };
}

export function serializeCarousel(carousel: CarouselRecord): Carousel {
  return {
    id: bigintToNumber(carousel.id),
    name: carousel.name,
    items: normalizeCarouselItems(carousel.items),
    createdAt: toIsoString(carousel.createdAt),
    updatedAt: toIsoString(carousel.updatedAt),
  };
}

export function serializeEmail(
  email: EmailRecord,
  gameKey: GameKey = DEFAULT_GAME_KEY,
): AdminEmail {
  const boundAccountId =
    typeof email.boundAccountId === "bigint"
      ? bigintToNumber(email.boundAccountId)
      : typeof email.boundAccountId === "number"
        ? email.boundAccountId
        : undefined;

  return {
    id: bigintToNumber(email.id),
    gameKey,
    prefix: email.prefix,
    postfix: email.postfix,
    email: `${email.prefix}${email.postfix}`,
    bindStatus: email.bindStatus as EmailBindStatus,
    ...(boundAccountId === undefined ? {} : { boundAccountId }),
    ...(email.boundAccountSerialNumber === undefined
      ? {}
      : { boundAccountSerialNumber: email.boundAccountSerialNumber }),
    createdAt: toIsoString(email.createdAt),
    updatedAt: toIsoString(email.updatedAt),
  };
}

export function serializeEmailPostfix(
  postfix: EmailPostfixRecord,
): AdminEmailPostfix {
  return {
    id: bigintToNumber(postfix.id),
    postfix: postfix.postfix,
    enabled: postfix.enabled,
    sortOrder: postfix.sortOrder,
    usageCount: postfix.usageCount ?? 0,
    createdAt: toIsoString(postfix.createdAt),
    updatedAt: toIsoString(postfix.updatedAt),
  };
}
