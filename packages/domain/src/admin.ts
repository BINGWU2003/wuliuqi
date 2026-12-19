import type { Prisma } from "@prisma/client";
import {
  ACCOUNT_SORT,
  ACCOUNT_STATUS,
  XIANYU_REMOTE_STATUS_LABELS,
  DEFAULT_GAME_KEY,
  EMAIL_BIND_STATUS,
  GAME_KEY,
  PRODUCT_VIEW_TAB,
  XIANYU_REMOTE_STATUS,
} from "@wuliuqi/types";
import type {
  AccountAttributes,
  AdminAccount,
  AdminAccountListResult,
  AdminAccountStatistics,
  AdminAccountTabCounts,
  AdminEmail,
  AdminEmailListResult,
  AdminEmailPostfix,
  Carousel,
  EmailBindStatus,
  GameAttributeDefinition,
  GameAttributeOption,
  GameKey,
  ProductViewTab,
} from "@wuliuqi/types";
import type {
  AdminAccountListQuery,
  AdminEmailCreateInput,
  AdminEmailListQuery,
  AdminEmailUpdateInput,
  CarouselUpdateInput,
  EmailPostfixCreateInput,
  EmailPostfixUpdateInput,
  GameAttributeDefinitionCreateInput,
  GameAttributeDefinitionUpdateInput,
} from "@wuliuqi/validators";
import { prisma } from "@wuliuqi/db";
import {
  serializeAdminProduct,
  serializeCarousel,
  serializeEmail,
  serializeEmailPostfix,
  serializeGameAttributeDefinition,
} from "./serializers";
import { emailDelegate, gameConfig, normalizeGameKey } from "./games";

type TransactionClient = Prisma.TransactionClient;
type AttributeDefinitionClient = Pick<
  TransactionClient,
  "gameAttributeDefinition"
>;
type RawQueryClient = Pick<TransactionClient, "$executeRaw" | "$queryRaw">;
type LinkedEmailProduct = {
  id: bigint;
  serialNumber: string | null;
  productId: string;
};
type EmailRecord = {
  id: bigint;
  prefix: string;
  postfix: string;
  bindStatus: number;
  createdAt: Date;
  updatedAt: Date;
};
type EmailPostfixRecord = {
  id: bigint;
  gameKey: string;
  postfix: string;
  enabled: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
};

const CODM_GAME_KEY: GameKey = DEFAULT_GAME_KEY;
const EMAIL_BOUND_STATUS = EMAIL_BIND_STATUS.bound;
const EMAIL_UNBOUND_STATUS = EMAIL_BIND_STATUS.unbound;
const TRANSACTION_OPTIONS = {
  maxWait: 10_000,
  timeout: 20_000,
} as const;

export class DomainError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status = 400,
    public readonly fieldPath?: (string | number)[],
  ) {
    super(message);
    this.name = "DomainError";
  }
}

export function parseEmailAddress(
  email?: string | null,
): { prefix: string; postfix: string } | null {
  if (!email) {
    return null;
  }

  const separatorIndex = email.lastIndexOf("@");

  if (separatorIndex <= 0 || separatorIndex === email.length - 1) {
    return null;
  }

  const prefix = email.slice(0, separatorIndex);
  const postfix = email.slice(separatorIndex + 1);

  return { prefix, postfix: `@${postfix}` };
}

function composeEmailAddress(prefix: string, postfix: string): string {
  return `${prefix}${postfix}`;
}

function normalizeEmailPostfix(postfix: string): string {
  const trimmed = postfix.trim();

  return trimmed.startsWith("@") ? trimmed : `@${trimmed}`;
}

async function getEmailPostfixUsageCount(
  client: unknown,
  postfix: string,
): Promise<number> {
  return Number(
    await emailDelegate(client, GAME_KEY.codm).count({ where: { postfix } }),
  );
}

async function serializeEmailPostfixWithUsage(
  client: unknown,
  postfix: EmailPostfixRecord,
): Promise<AdminEmailPostfix> {
  const usageCount = await getEmailPostfixUsageCount(client, postfix.postfix);

  return serializeEmailPostfix({ ...postfix, usageCount });
}

async function assertEmailPostfixEnabled(
  tx: TransactionClient,
  postfix: string,
) {
  const emailPostfix = await tx.gameEmailPostfix.findFirst({
    where: {
      postfix,
      enabled: true,
    },
  });

  if (!emailPostfix) {
    throw new DomainError("EMAIL_POSTFIX_DISABLED", "邮箱后缀未启用或不存在");
  }
}

function normalizeDefinitionOptions(
  definition: Pick<GameAttributeDefinitionCreateInput, "options" | "type">,
): GameAttributeOption[] {
  if (definition.type === "number") {
    return [];
  }

  return definition.options;
}

function assertSelectOptions(options: GameAttributeOption[]) {
  if (options.length === 0) {
    throw new DomainError("BAD_REQUEST", "下拉属性至少需要一个选项");
  }
}

export async function listAttributeDefinitionsForGame(
  client: AttributeDefinitionClient,
  gameKey: string | null = CODM_GAME_KEY,
  enabledOnly = false,
): Promise<GameAttributeDefinition[]> {
  const normalizedGameKey = normalizeGameKey(gameKey);
  const definitions = await client.gameAttributeDefinition.findMany({
    where: {
      gameKey: normalizedGameKey,
      deletedAt: null,
      ...(enabledOnly ? { enabled: true } : {}),
    },
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
  });

  return definitions.map(serializeGameAttributeDefinition);
}

function hasAccountAttributeValue(
  attributes: AccountAttributes,
  attrKey: string,
) {
  const value = attributes[attrKey];

  return value !== undefined && value !== "";
}

export async function listAttributeDefinitionsForUpdate(
  client: AttributeDefinitionClient,
  existingAttributes: AccountAttributes,
  gameKey: GameKey = CODM_GAME_KEY,
) {
  const definitions = await listAttributeDefinitionsForGame(client, gameKey);

  return definitions.filter(
    (definition) =>
      definition.enabled ||
      hasAccountAttributeValue(existingAttributes, definition.attrKey),
  );
}

async function countGameAttributeUsage(
  client: Pick<RawQueryClient, "$queryRaw">,
  attrKey: string,
  gameKey: string | null = CODM_GAME_KEY,
) {
  normalizeGameKey(gameKey);
  const [row] = await client.$queryRaw<Array<{ usageCount: bigint }>>`
    SELECT count(*)::bigint AS "usageCount"
    FROM "product_extensions"
    WHERE "attributes" ? ${attrKey}
      AND "attributes" ->> ${attrKey} <> ''
  `;

  return Number(row?.usageCount ?? 0);
}

async function listGameAttributeUsageCounts(gameKey: string) {
  const normalizedGameKey = normalizeGameKey(gameKey);
  const rows = await prisma.$queryRaw<
    Array<{ id: bigint; usageCount: bigint }>
  >`
    SELECT
      definitions."id",
      count(products."local_id")::bigint AS "usageCount"
    FROM "game_attribute_definitions" definitions
    LEFT JOIN "product_extensions" products
      ON products."attributes" ? definitions."attr_key"
      AND products."attributes" ->> definitions."attr_key" <> ''
    WHERE definitions."game_key" = ${normalizedGameKey}
      AND definitions."deleted_at" IS NULL
    GROUP BY definitions."id"
  `;

  return new Map(
    rows.map((row) => [row.id.toString(), Number(row.usageCount)]),
  );
}

export function normalizeAccountAttributesForWrite(
  attributes: AccountAttributes | undefined,
  definitions: GameAttributeDefinition[],
  existingAttributes?: AccountAttributes,
): AccountAttributes {
  if (!attributes) {
    return {};
  }

  const nextAttributes: AccountAttributes = {};

  for (const definition of definitions) {
    const value = attributes[definition.attrKey];

    if (value === undefined || value === "") {
      continue;
    }

    if (definition.type === "number") {
      const numberValue =
        typeof value === "number" ? value : Number(String(value).trim());

      if (!Number.isInteger(numberValue) || numberValue < 0) {
        throw new DomainError(
          "BAD_ACCOUNT_ATTRIBUTE",
          `${definition.label}必须是非负整数`,
          400,
          ["attributes", definition.attrKey],
        );
      }

      nextAttributes[definition.attrKey] = numberValue;
      continue;
    }

    const stringValue = String(value);
    const existingValue = existingAttributes?.[definition.attrKey];
    const isUnchangedDisabledValue =
      !definition.enabled && existingValue === stringValue;

    if (
      !isUnchangedDisabledValue &&
      !definition.options.some((option) => option.value === stringValue)
    ) {
      throw new DomainError(
        "BAD_ACCOUNT_ATTRIBUTE",
        `${definition.label}选项无效`,
        400,
        ["attributes", definition.attrKey],
      );
    }

    nextAttributes[definition.attrKey] = stringValue;
  }

  return nextAttributes;
}

function assertNewEmailPrefix(prefix: string): void {
  if (prefix.includes("@")) {
    throw new DomainError("BAD_REQUEST", "邮箱前缀不能包含 @");
  }
}

function assertEmailPrefixMutation(
  existingPrefix: string,
  nextPrefix: string,
): void {
  if (nextPrefix.includes("@") && nextPrefix !== existingPrefix) {
    throw new DomainError("BAD_REQUEST", "邮箱前缀不能包含 @");
  }
}

const ACTIVE_EMAIL_PRODUCT_WHERE: Prisma.XianyuProductWhereInput = {
  saleId: null,
};

async function getExpectedEmailBindStatus(
  tx: TransactionClient,
  email?: string | null,
): Promise<EmailBindStatus> {
  if (!email) {
    return EMAIL_UNBOUND_STATUS;
  }

  const activeProduct = await tx.xianyuProduct.findFirst({
    where: {
      email,
      ...ACTIVE_EMAIL_PRODUCT_WHERE,
    },
    select: { id: true },
  });

  return activeProduct ? EMAIL_BOUND_STATUS : EMAIL_UNBOUND_STATUS;
}

async function findLinkedProductByEmail(
  client: Pick<TransactionClient, "xianyuProduct">,
  email?: string | null,
): Promise<LinkedEmailProduct | null> {
  if (!email) {
    return null;
  }

  return client.xianyuProduct.findFirst({
    where: {
      email,
      ...ACTIVE_EMAIL_PRODUCT_WHERE,
    },
    orderBy: [{ updatedAt: "desc" }],
    select: {
      id: true,
      serialNumber: true,
      productId: true,
    },
  });
}

async function assertEmailAddressNotLinked(
  tx: TransactionClient,
  email: string,
  action: string,
) {
  const linked = await findLinkedProductByEmail(tx, email);

  if (linked) {
    const label = linked.serialNumber ?? linked.productId;
    throw new DomainError(
      "EMAIL_LINKED",
      `该邮箱已关联商品 ${label}，无法${action}`,
    );
  }
}

export async function syncEmailBindStatusFromProducts(
  tx: TransactionClient,
  email?: string | null,
  gameKey: GameKey = CODM_GAME_KEY,
) {
  const parts = parseEmailAddress(email);

  if (!parts) {
    return;
  }

  const bindStatus = await getExpectedEmailBindStatus(tx, email);

  await emailDelegate(tx, gameKey).updateMany({
    where: {
      prefix: parts.prefix,
      postfix: parts.postfix,
      NOT: { bindStatus },
    },
    data: { bindStatus },
  });
}

export async function assertOptionalEmailForWrite(
  tx: TransactionClient,
  email?: string | null,
  currentProductId?: bigint,
  gameKey: GameKey = CODM_GAME_KEY,
): Promise<EmailRecord | null> {
  if (!email) {
    return null;
  }

  const parts = parseEmailAddress(email);
  if (!parts) {
    throw new DomainError("BAD_REQUEST", "邮箱格式无效");
  }

  const emailRecord = (await emailDelegate(tx, gameKey).findFirst({
    where: {
      prefix: parts.prefix,
      postfix: parts.postfix,
    },
    select: {
      id: true,
      prefix: true,
      postfix: true,
      bindStatus: true,
      createdAt: true,
      updatedAt: true,
    },
  })) as EmailRecord | null;

  if (!emailRecord) {
    throw new DomainError("EMAIL_NOT_FOUND", "绑定邮箱不存在");
  }

  const boundProduct = await tx.xianyuProduct.findFirst({
    where: {
      email,
      ...ACTIVE_EMAIL_PRODUCT_WHERE,
      ...(currentProductId === undefined
        ? {}
        : { NOT: { id: currentProductId } }),
    },
    select: {
      serialNumber: true,
      productId: true,
    },
  });

  if (boundProduct) {
    const label = boundProduct.serialNumber ?? boundProduct.productId;
    throw new DomainError(
      "EMAIL_BOUND",
      `该邮箱已被商品 ${label} 绑定，无法重复使用`,
      409,
    );
  }

  return emailRecord;
}

export async function releaseEmailBindStatus(
  tx: TransactionClient,
  email?: string | null,
  gameKey: GameKey = CODM_GAME_KEY,
) {
  const parts = parseEmailAddress(email);

  if (!parts) {
    return;
  }

  await emailDelegate(tx, gameKey).updateMany({
    where: {
      prefix: parts.prefix,
      postfix: parts.postfix,
      NOT: { bindStatus: EMAIL_UNBOUND_STATUS },
    },
    data: { bindStatus: EMAIL_UNBOUND_STATUS },
  });
}

async function getNextCounterValue(
  tx: TransactionClient,
  counterName: string,
  label?: string,
) {
  try {
    const counter = await tx.sequenceCounter.update({
      where: { counterName },
      data: { currentValue: { increment: 1 } },
    });

    return counter.currentValue;
  } catch {
    throw new DomainError(
      "COUNTER_NOT_FOUND",
      label
        ? `${label} ${counterName} 不存在，请先初始化该计数器`
        : `计数器 ${counterName} 不存在`,
      404,
    );
  }
}

export async function nextCodmSerial(tx: TransactionClient) {
  const game = gameConfig(DEFAULT_GAME_KEY);
  const value = await getNextCounterValue(
    tx,
    game.accountCounterName,
    `${game.label}账号序号计数器`,
  );
  return `${game.serialPrefix}${value}`;
}

function tabWhere(tab: ProductViewTab): Prisma.XianyuProductWhereInput {
  switch (tab) {
    case PRODUCT_VIEW_TAB.listed:
      return {
        ignored: false,
        saleId: null,
        remoteStatus: XIANYU_REMOTE_STATUS.listed,
      };
    case PRODUCT_VIEW_TAB.shop:
      return {
        ignored: false,
        saleId: null,
        remoteStatus: XIANYU_REMOTE_STATUS.listed,
        showInShop: true,
      };
    case PRODUCT_VIEW_TAB.pendingShop:
      return {
        ignored: false,
        saleId: null,
        remoteStatus: XIANYU_REMOTE_STATUS.listed,
        showInShop: false,
      };
    case PRODUCT_VIEW_TAB.offline:
      return {
        ignored: false,
        saleId: null,
        remoteStatus: {
          notIn: [XIANYU_REMOTE_STATUS.listed, XIANYU_REMOTE_STATUS.sold],
        },
      };
    case PRODUCT_VIEW_TAB.sold:
      return {
        ignored: false,
        OR: [
          { remoteStatus: XIANYU_REMOTE_STATUS.sold },
          { saleId: { not: null } },
        ],
      };
    case PRODUCT_VIEW_TAB.ignored:
      return { ignored: true };
    case PRODUCT_VIEW_TAB.all:
    default:
      return { ignored: false };
  }
}

export async function listAdminAccounts(
  query: AdminAccountListQuery,
  searchEmail = true,
): Promise<AdminAccountListResult> {
  const gameKey = normalizeGameKey(query.game_key);
  const andConditions: Prisma.XianyuProductWhereInput[] = [];

  if (query.tab !== undefined) {
    andConditions.push(tabWhere(query.tab));
  } else if (query.ignored === "true") {
    andConditions.push({ ignored: true });
  } else if (query.ignored !== "all") {
    andConditions.push({ ignored: false });
  }

  if (
    (query.product_status !== undefined ||
      query.publish_status !== undefined) &&
    (query.tab !== undefined ||
      query.status !== undefined ||
      query.remote_status !== undefined)
  )
    throw new DomainError("FILTER", "请勿混用旧版状态与官方状态筛选", 400);
  if (query.publish_status !== undefined)
    andConditions.push({ publishStatus: query.publish_status });
  if (query.review !== undefined)
    andConditions.push({ review: query.review ? { not: null } : null });
  if (query.visible !== undefined)
    andConditions.push({ visibleInShop: query.visible });
  if (query.show_in_shop !== undefined)
    andConditions.push({ showInShop: query.show_in_shop });
  if (query.sold !== undefined)
    andConditions.push({ saleId: query.sold ? { not: null } : null });
  if (query.status !== undefined) {
    if (query.status === ACCOUNT_STATUS.listed) {
      andConditions.push({
        saleId: null,
        remoteStatus: XIANYU_REMOTE_STATUS.listed,
      });
    } else if (query.status === ACCOUNT_STATUS.sold) {
      andConditions.push({
        OR: [
          { remoteStatus: XIANYU_REMOTE_STATUS.sold },
          { saleId: { not: null } },
        ],
      });
    } else {
      andConditions.push({
        saleId: null,
        remoteStatus: {
          notIn: [XIANYU_REMOTE_STATUS.listed, XIANYU_REMOTE_STATUS.sold],
        },
      });
    }
  }

  if (query.shop_id) {
    andConditions.push({ shopId: query.shop_id });
  }

  if (query.sync_state) {
    andConditions.push({ syncState: query.sync_state });
  }

  if (query.min_price !== undefined || query.max_price !== undefined) {
    andConditions.push({
      price: {
        gte: query.min_price,
        lte: query.max_price,
      },
    });
  }

  if (query.updated_from !== undefined || query.updated_to !== undefined) {
    andConditions.push({
      updatedAt: {
        gte: query.updated_from,
        lte: query.updated_to,
      },
    });
  }

  if (query.keyword) {
    andConditions.push({
      OR: [
        { title: { contains: query.keyword } },
        { description: { contains: query.keyword } },
        { serialNumber: { contains: query.keyword } },
        { productId: { contains: query.keyword } },
        { itemId: { contains: query.keyword } },
        ...(searchEmail ? [{ email: { contains: query.keyword } }] : []),
      ],
    });
  }

  const official = query.product_status ?? query.remote_status;
  if (official !== undefined) andConditions.push({ remoteStatus: official });
  else if (query.tab === undefined && query.status === undefined)
    andConditions.push({ remoteStatus: { not: -1 } });
  const where: Prisma.XianyuProductWhereInput = { AND: andConditions };
  const orderBy: Prisma.XianyuProductOrderByWithRelationInput =
    query.sort === ACCOUNT_SORT.priceAsc
      ? { price: "asc" }
      : query.sort === ACCOUNT_SORT.priceDesc
        ? { price: "desc" }
        : { updatedAt: "desc" };

  const baseShopFilter: Prisma.XianyuProductWhereInput = query.shop_id
    ? { shopId: query.shop_id }
    : {};

  const [
    total,
    products,
    attributeDefinitions,
    allCount,
    listedCount,
    shopCount,
    pendingShopCount,
    offlineCount,
    soldCount,
    ignoredCount,
  ] = await Promise.all([
    prisma.xianyuProduct.count({ where }),
    prisma.xianyuProduct.findMany({
      where,
      include: { shop: true },
      orderBy,
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),
    listAttributeDefinitionsForGame(prisma, gameKey),
    prisma.xianyuProduct.count({
      where: { AND: [baseShopFilter, tabWhere(PRODUCT_VIEW_TAB.all)] },
    }),
    prisma.xianyuProduct.count({
      where: { AND: [baseShopFilter, tabWhere(PRODUCT_VIEW_TAB.listed)] },
    }),
    prisma.xianyuProduct.count({
      where: { AND: [baseShopFilter, tabWhere(PRODUCT_VIEW_TAB.shop)] },
    }),
    prisma.xianyuProduct.count({
      where: {
        AND: [baseShopFilter, tabWhere(PRODUCT_VIEW_TAB.pendingShop)],
      },
    }),
    prisma.xianyuProduct.count({
      where: { AND: [baseShopFilter, tabWhere(PRODUCT_VIEW_TAB.offline)] },
    }),
    prisma.xianyuProduct.count({
      where: { AND: [baseShopFilter, tabWhere(PRODUCT_VIEW_TAB.sold)] },
    }),
    prisma.xianyuProduct.count({
      where: { AND: [baseShopFilter, tabWhere(PRODUCT_VIEW_TAB.ignored)] },
    }),
  ]);

  const tabCounts: AdminAccountTabCounts = {
    all: allCount,
    listed: listedCount,
    shop: shopCount,
    pendingShop: pendingShopCount,
    offline: offlineCount,
    sold: soldCount,
    ignored: ignoredCount,
  };

  return {
    list: products.map((product) =>
      serializeAdminProduct(product, attributeDefinitions, gameKey),
    ),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
    tabCounts,
    gameKey,
    keyword: query.keyword,
    priceRange:
      query.min_price !== undefined || query.max_price !== undefined
        ? {
            minPrice: query.min_price,
            maxPrice: query.max_price,
          }
        : undefined,
  };
}

export async function getAdminAccountById(
  id: number,
  gameKeyInput: string | null = CODM_GAME_KEY,
): Promise<AdminAccount | null> {
  const gameKey = normalizeGameKey(gameKeyInput);
  const [product, attributeDefinitions] = await Promise.all([
    prisma.xianyuProduct.findUnique({
      where: { id },
      include: { shop: true },
    }),
    listAttributeDefinitionsForGame(prisma, gameKey),
  ]);

  return product
    ? serializeAdminProduct(product, attributeDefinitions, gameKey)
    : null;
}

export async function getAdminAccountStatistics(
  gameKeyInput: string | null = CODM_GAME_KEY,
): Promise<AdminAccountStatistics> {
  normalizeGameKey(gameKeyInput);
  const products = await prisma.xianyuProduct.findMany({
    select: {
      remoteStatus: true,
      saleId: true,
      saleCost: true,
      price: true,
      costPrice: true,
      soldPrice: true,
      soldAt: true,
      visibleInShop: true,
      ignored: true,
    },
  });
  const today = new Date(Date.now() + 28800000).toISOString().slice(0, 10);
  const byStatus = new Map<
    number,
    { count: number; cost: number; value: number; revenue: number }
  >();
  const units = (n: unknown) => Math.round(Number(n ?? 0) * 100);
  const summary = {
    pendingTimeCount: 0,
    pendingCostCount: 0,
    todayRevenue: 0,
    monthRevenue: 0,
    totalCount: 0,
    listedCount: 0,
    unlistedCount: 0,
    soldCount: 0,
    shopVisibleCount: 0,
    pendingSoldPriceCount: 0,
    totalValue: 0,
    totalCost: 0,
    listedValue: 0,
    listedCost: 0,
    unlistedValue: 0,
    unlistedCost: 0,
    soldValue: 0,
    soldRevenue: 0,
    soldCost: 0,
    soldProfit: 0,
    availableValue: 0,
    availableCost: 0,
    availableEstimatedProfit: 0,
  };
  for (const p of products) {
    const price = units(p.price),
      cost = units(p.costPrice);
    const bucket = byStatus.get(p.remoteStatus) ?? {
      count: 0,
      cost: 0,
      value: 0,
      revenue: 0,
    };
    byStatus.set(p.remoteStatus, bucket);
    bucket.count++;
    bucket.cost += cost;
    bucket.value += price;
    if (p.saleId) {
      const revenue = units(p.soldPrice);
      if (p.saleCost == null) summary.pendingCostCount++;
      if (!p.soldAt) summary.pendingTimeCount++;
      else if (p.soldPrice != null) {
        const day = new Date(p.soldAt.getTime() + 28800000)
          .toISOString()
          .slice(0, 10);
        if (day === today) summary.todayRevenue += revenue;
        if (day.slice(0, 7) === today.slice(0, 7))
          summary.monthRevenue += revenue;
      }
      summary.soldCount++;
      summary.soldValue += price;
      summary.soldCost += units(p.saleCost);
      if (p.soldPrice == null) summary.pendingSoldPriceCount++;
      else {
        summary.soldRevenue += revenue;
        bucket.revenue += revenue;
        if (p.saleCost != null)
          summary.soldProfit += revenue - units(p.saleCost);
      }
    }
    if (p.remoteStatus === -1) continue;
    summary.totalCount++;
    summary.totalValue += price;
    summary.totalCost += cost;
    if (p.visibleInShop) summary.shopVisibleCount++;
    if (p.remoteStatus === 22) {
      summary.listedCount++;
      summary.listedValue += price;
      summary.listedCost += cost;
    } else {
      summary.unlistedCount++;
      summary.unlistedValue += price;
      summary.unlistedCost += cost;
    }
    if (!p.ignored && !p.saleId && p.remoteStatus !== 33) {
      summary.availableCost += cost;
      summary.availableValue += price;
      if (p.costPrice != null) summary.availableEstimatedProfit += price - cost;
    }
  }
  for (const key of Object.keys(summary) as (keyof typeof summary)[])
    if (!key.endsWith("Count")) summary[key] /= 100;
  return {
    summary,
    statusBreakdown: [...byStatus]
      .sort(([a], [b]) => a - b)
      .map(([status, b]) => ({
        status,
        label: XIANYU_REMOTE_STATUS_LABELS[status] ?? "未知状态 " + status,
        count: b.count,
        totalValue: b.value / 100,
        totalCost: b.cost / 100,
        totalRevenue: b.revenue / 100,
      })),
  };
}

export async function listAdminEmailPostfixes(): Promise<AdminEmailPostfix[]> {
  const postfixes = (await prisma.gameEmailPostfix.findMany({
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
  })) as EmailPostfixRecord[];

  return Promise.all(
    postfixes.map((postfix) => serializeEmailPostfixWithUsage(prisma, postfix)),
  );
}

export async function createAdminEmailPostfix(
  input: EmailPostfixCreateInput,
): Promise<AdminEmailPostfix> {
  const postfix = normalizeEmailPostfix(input.postfix);
  const existingPostfix = await prisma.gameEmailPostfix.findUnique({
    where: { postfix },
  });

  if (existingPostfix) {
    throw new DomainError("DUPLICATE_EMAIL_POSTFIX", "该邮箱后缀已存在");
  }

  const created = (await prisma.gameEmailPostfix.create({
    data: {
      gameKey: "global",
      postfix,
      enabled: input.enabled,
      sortOrder: input.sortOrder,
    },
  })) as EmailPostfixRecord;

  return serializeEmailPostfixWithUsage(prisma, created);
}

export async function updateAdminEmailPostfix(
  id: number,
  input: EmailPostfixUpdateInput,
): Promise<AdminEmailPostfix> {
  const existingPostfix = (await prisma.gameEmailPostfix.findUnique({
    where: { id },
  })) as EmailPostfixRecord | null;

  if (!existingPostfix) {
    throw new DomainError("NOT_FOUND", "邮箱后缀不存在", 404);
  }

  const nextPostfix =
    input.postfix === undefined
      ? existingPostfix.postfix
      : normalizeEmailPostfix(input.postfix);

  if (nextPostfix !== existingPostfix.postfix) {
    const usageCount = await getEmailPostfixUsageCount(
      prisma,
      existingPostfix.postfix,
    );

    if (usageCount > 0) {
      throw new DomainError(
        "EMAIL_POSTFIX_IN_USE",
        "该邮箱后缀已被邮箱使用，只能停用，不能修改",
        409,
      );
    }

    const conflictPostfix = await prisma.gameEmailPostfix.findUnique({
      where: { postfix: nextPostfix },
    });

    if (conflictPostfix) {
      throw new DomainError("DUPLICATE_EMAIL_POSTFIX", "该邮箱后缀已存在");
    }
  }

  const updated = (await prisma.gameEmailPostfix.update({
    where: { id },
    data: {
      postfix: input.postfix === undefined ? undefined : nextPostfix,
      enabled: input.enabled,
      sortOrder: input.sortOrder,
    },
  })) as EmailPostfixRecord;

  return serializeEmailPostfixWithUsage(prisma, updated);
}

export async function deleteAdminEmailPostfix(id: number): Promise<void> {
  const existingPostfix = (await prisma.gameEmailPostfix.findUnique({
    where: { id },
  })) as EmailPostfixRecord | null;

  if (!existingPostfix) {
    throw new DomainError("NOT_FOUND", "邮箱后缀不存在", 404);
  }

  const usageCount = await getEmailPostfixUsageCount(
    prisma,
    existingPostfix.postfix,
  );

  if (usageCount > 0) {
    throw new DomainError(
      "EMAIL_POSTFIX_IN_USE",
      "该邮箱后缀已被邮箱使用，只能停用，不能删除",
      409,
    );
  }

  await prisma.gameEmailPostfix.delete({ where: { id } });
}

export async function listAdminEmails(
  query: AdminEmailListQuery,
): Promise<AdminEmailListResult> {
  const gameKey = normalizeGameKey(query.game_key);
  const emailsDelegate = emailDelegate(prisma, gameKey);
  const where: Prisma.CodmEmailWhereInput = {};

  if (query.bind_status !== undefined) {
    where.bindStatus = query.bind_status;
  }

  if (query.keyword) {
    where.OR = [
      { prefix: { contains: query.keyword } },
      { postfix: { contains: query.keyword } },
    ];
  }

  const total = await emailsDelegate.count({ where });
  const emails = (await emailsDelegate.findMany({
    where,
    orderBy: [{ postfix: "asc" }, { updatedAt: "desc" }],
    skip: (query.page - 1) * query.limit,
    take: query.limit,
  })) as EmailRecord[];
  const emailAddresses = emails.map(
    (email) => `${email.prefix}${email.postfix}`,
  );
  const boundProducts =
    emailAddresses.length > 0
      ? await prisma.xianyuProduct.findMany({
          where: {
            email: { in: emailAddresses },
            ...ACTIVE_EMAIL_PRODUCT_WHERE,
          },
          orderBy: [{ updatedAt: "desc" }],
          select: {
            email: true,
            id: true,
            serialNumber: true,
            productId: true,
          },
        })
      : [];
  const productByEmail = new Map<string, LinkedEmailProduct>();

  for (const product of boundProducts) {
    if (product.email && !productByEmail.has(product.email)) {
      productByEmail.set(product.email, product);
    }
  }

  return {
    list: emails.map((email) => {
      const bound = productByEmail.get(`${email.prefix}${email.postfix}`);

      return serializeEmail(
        {
          ...email,
          boundAccountId: bound?.id,
          boundAccountSerialNumber: bound?.serialNumber ?? bound?.productId,
        },
        gameKey,
      );
    }),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
    keyword: query.keyword,
    gameKey,
  };
}

export async function getAdminEmailById(
  id: number,
  gameKeyInput: string | null = CODM_GAME_KEY,
): Promise<AdminEmail | null> {
  const gameKey = normalizeGameKey(gameKeyInput);
  const email = (await emailDelegate(prisma, gameKey).findUnique({
    where: { id },
  })) as EmailRecord | null;

  if (!email) {
    return null;
  }

  const linked = await findLinkedProductByEmail(
    prisma,
    composeEmailAddress(email.prefix, email.postfix),
  );

  return serializeEmail(
    {
      ...email,
      boundAccountId: linked?.id,
      boundAccountSerialNumber: linked?.serialNumber ?? linked?.productId,
    },
    gameKey,
  );
}

export async function createAdminEmail(
  input: AdminEmailCreateInput,
): Promise<AdminEmail> {
  assertNewEmailPrefix(input.prefix);
  const gameKey = normalizeGameKey(input.gameKey);
  const postfix = normalizeEmailPostfix(input.postfix);

  return prisma.$transaction(async (tx) => {
    const emails = emailDelegate(tx, gameKey);
    const existingEmail = await emails.findFirst({
      where: { prefix: input.prefix, postfix },
    });

    if (existingEmail) {
      throw new DomainError("DUPLICATE_EMAIL", "该邮箱已存在");
    }

    await assertEmailPostfixEnabled(tx, postfix);

    const bindStatus = await getExpectedEmailBindStatus(
      tx,
      composeEmailAddress(input.prefix, postfix),
    );
    const email = await emails.create({
      data: {
        prefix: input.prefix,
        postfix,
        bindStatus,
      },
    });

    return serializeEmail(email as EmailRecord, gameKey);
  }, TRANSACTION_OPTIONS);
}

export async function updateAdminEmail(
  id: number,
  input: AdminEmailUpdateInput,
  gameKeyInput: string | null = CODM_GAME_KEY,
): Promise<AdminEmail> {
  const gameKey = normalizeGameKey(gameKeyInput);

  return prisma.$transaction(async (tx) => {
    const emails = emailDelegate(tx, gameKey);
    const existingEmail = (await emails.findUnique({
      where: { id },
    })) as EmailRecord | null;

    if (!existingEmail) {
      throw new DomainError("NOT_FOUND", "邮箱未找到", 404);
    }

    const nextPrefix = input.prefix ?? existingEmail.prefix;
    const nextPostfix =
      input.postfix === undefined
        ? existingEmail.postfix
        : normalizeEmailPostfix(input.postfix);
    const existingAddress = composeEmailAddress(
      existingEmail.prefix,
      existingEmail.postfix,
    );
    const nextAddress = composeEmailAddress(nextPrefix, nextPostfix);
    const addressChanged = nextAddress !== existingAddress;

    assertEmailPrefixMutation(existingEmail.prefix, nextPrefix);

    if (addressChanged) {
      await assertEmailAddressNotLinked(tx, existingAddress, "修改邮箱地址");
      await assertEmailPostfixEnabled(tx, nextPostfix);

      const conflictEmail = await emails.findFirst({
        where: {
          prefix: nextPrefix,
          postfix: nextPostfix,
          NOT: { id },
        },
      });

      if (conflictEmail) {
        throw new DomainError("DUPLICATE_EMAIL", "该邮箱已被其他记录使用");
      }
    }

    const bindStatus = await getExpectedEmailBindStatus(tx, nextAddress);
    const email = await emails.update({
      where: { id },
      data: {
        prefix: input.prefix,
        postfix: input.postfix === undefined ? undefined : nextPostfix,
        bindStatus,
      },
    });

    return serializeEmail(email as EmailRecord, gameKey);
  }, TRANSACTION_OPTIONS);
}

export async function deleteAdminEmail(
  id: number,
  gameKeyInput: string | null = CODM_GAME_KEY,
): Promise<void> {
  const gameKey = normalizeGameKey(gameKeyInput);

  await prisma.$transaction(async (tx) => {
    const emails = emailDelegate(tx, gameKey);
    const existingEmail = (await emails.findUnique({
      where: { id },
    })) as EmailRecord | null;

    if (!existingEmail) {
      throw new DomainError("NOT_FOUND", "邮箱未找到", 404);
    }

    await assertEmailAddressNotLinked(
      tx,
      composeEmailAddress(existingEmail.prefix, existingEmail.postfix),
      "删除",
    );

    await emails.delete({ where: { id } });
  }, TRANSACTION_OPTIONS);
}

export async function updateAdminEmailBindStatus(
  id: number,
  bindStatus: EmailBindStatus,
  gameKeyInput: string | null = CODM_GAME_KEY,
): Promise<AdminEmail> {
  const gameKey = normalizeGameKey(gameKeyInput);

  return prisma.$transaction(async (tx) => {
    const emails = emailDelegate(tx, gameKey);
    const existingEmail = (await emails.findUnique({
      where: { id },
    })) as EmailRecord | null;

    if (!existingEmail) {
      throw new DomainError("NOT_FOUND", "邮箱未找到", 404);
    }

    const expectedBindStatus = await getExpectedEmailBindStatus(
      tx,
      composeEmailAddress(existingEmail.prefix, existingEmail.postfix),
    );

    if (bindStatus !== expectedBindStatus) {
      throw new DomainError(
        "EMAIL_BIND_STATUS_CONFLICT",
        expectedBindStatus === EMAIL_BOUND_STATUS
          ? "该邮箱仍被在库商品使用，无法标记为未绑定"
          : "该邮箱没有在库商品使用，无法标记为已绑定",
      );
    }

    const email = await emails.update({
      where: { id },
      data: { bindStatus: expectedBindStatus },
    });

    return serializeEmail(email as EmailRecord, gameKey);
  }, TRANSACTION_OPTIONS);
}

export async function listAdminGameAttributeDefinitions(
  gameKey: string | null = CODM_GAME_KEY,
): Promise<GameAttributeDefinition[]> {
  const normalizedGameKey = normalizeGameKey(gameKey);
  const [definitions, usageCounts] = await Promise.all([
    prisma.gameAttributeDefinition.findMany({
      where: {
        gameKey: normalizedGameKey,
        deletedAt: null,
      },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    }),
    listGameAttributeUsageCounts(normalizedGameKey),
  ]);

  return definitions.map((definition) =>
    serializeGameAttributeDefinition(
      definition,
      usageCounts.get(definition.id.toString()) ?? 0,
    ),
  );
}

export async function createAdminGameAttributeDefinition(
  input: GameAttributeDefinitionCreateInput,
): Promise<GameAttributeDefinition> {
  const options = normalizeDefinitionOptions(input);

  if (input.type === "select") {
    assertSelectOptions(options);
  }

  const existing = await prisma.gameAttributeDefinition.findUnique({
    where: {
      gameKey_attrKey: {
        gameKey: input.gameKey,
        attrKey: input.attrKey,
      },
    },
  });

  if (existing) {
    throw new DomainError("DUPLICATE_ATTRIBUTE", "该属性标识已存在");
  }

  const definition = await prisma.gameAttributeDefinition.create({
    data: {
      gameKey: input.gameKey,
      attrKey: input.attrKey,
      label: input.label,
      type: input.type,
      unit: input.unit,
      options: options as unknown as Prisma.InputJsonValue,
      enabled: input.enabled,
      sortOrder: input.sortOrder,
    },
  });

  return serializeGameAttributeDefinition(definition);
}

export async function updateAdminGameAttributeDefinition(
  id: number,
  input: GameAttributeDefinitionUpdateInput,
): Promise<GameAttributeDefinition> {
  const existing = await prisma.gameAttributeDefinition.findFirst({
    where: { id, deletedAt: null },
  });

  if (!existing) {
    throw new DomainError("NOT_FOUND", "属性配置不存在", 404);
  }

  const existingDefinition = serializeGameAttributeDefinition(existing);
  const nextGameKey = input.gameKey ?? existingDefinition.gameKey;
  const nextAttrKey = input.attrKey ?? existingDefinition.attrKey;
  const nextType = input.type ?? existingDefinition.type;
  const nextOptions = normalizeDefinitionOptions({
    type: nextType,
    options: input.options ?? existingDefinition.options,
  });
  const usageCount =
    nextGameKey !== existingDefinition.gameKey ||
    nextAttrKey !== existingDefinition.attrKey ||
    nextType !== existingDefinition.type
      ? await countGameAttributeUsage(
          prisma,
          existingDefinition.attrKey,
          nextGameKey,
        )
      : 0;

  if (usageCount > 0) {
    throw new DomainError(
      "ATTRIBUTE_IN_USE",
      `已有 ${usageCount} 个商品使用该属性，不能修改属性标识或类型。`,
      409,
    );
  }

  if (nextType === "select") {
    assertSelectOptions(nextOptions);
  }

  if (
    nextGameKey !== existingDefinition.gameKey ||
    nextAttrKey !== existingDefinition.attrKey
  ) {
    const conflict = await prisma.gameAttributeDefinition.findUnique({
      where: {
        gameKey_attrKey: {
          gameKey: nextGameKey,
          attrKey: nextAttrKey,
        },
      },
    });

    if (conflict && conflict.id !== existing.id) {
      throw new DomainError("DUPLICATE_ATTRIBUTE", "该属性标识已存在");
    }
  }

  const definition = await prisma.gameAttributeDefinition.update({
    where: { id },
    data: {
      gameKey: input.gameKey,
      attrKey: input.attrKey,
      label: input.label,
      type: input.type,
      unit: nextType === "number" ? input.unit : null,
      options: nextOptions as unknown as Prisma.InputJsonValue,
      enabled: input.enabled,
      sortOrder: input.sortOrder,
    },
  });

  return serializeGameAttributeDefinition(definition);
}

export async function deleteAdminGameAttributeDefinition(
  id: number,
): Promise<GameAttributeDefinition> {
  const existing = await prisma.gameAttributeDefinition.findFirst({
    where: { id, deletedAt: null },
  });

  if (!existing) {
    throw new DomainError("NOT_FOUND", "属性配置不存在", 404);
  }

  const usageCount = await countGameAttributeUsage(
    prisma,
    existing.attrKey,
    normalizeGameKey(existing.gameKey),
  );

  if (usageCount > 0) {
    throw new DomainError(
      "ATTRIBUTE_IN_USE",
      `已有 ${usageCount} 个商品使用该属性，不能删除。请先停用或清空商品属性值。`,
      409,
    );
  }

  const definition = await prisma.gameAttributeDefinition.update({
    where: { id },
    data: {
      enabled: false,
      deletedAt: new Date(),
    },
  });

  return serializeGameAttributeDefinition(definition);
}

export async function clearAdminGameAttributeDefinitionValues(
  id: number,
): Promise<{ clearedCount: number }> {
  const existing = await prisma.gameAttributeDefinition.findFirst({
    where: { id, deletedAt: null },
  });

  if (!existing) {
    throw new DomainError("NOT_FOUND", "属性配置不存在", 404);
  }

  normalizeGameKey(existing.gameKey);
  const clearedCount = await prisma.$executeRaw`
    UPDATE "product_extensions"
    SET "updated_at" = now() AT TIME ZONE 'UTC', "attributes" = "attributes" - ${existing.attrKey}
    WHERE "attributes" ? ${existing.attrKey}
      AND "attributes" ->> ${existing.attrKey} <> ''
  `;

  return { clearedCount };
}

export async function updateCarouselByName(
  name: string,
  input: CarouselUpdateInput,
): Promise<Carousel> {
  const existingCarousel = await prisma.carousel.findUnique({
    where: { name },
  });

  if (!existingCarousel) {
    throw new DomainError("NOT_FOUND", "轮播图配置未找到", 404);
  }

  const items = input.items.map((item, index) => ({
    sort_order: index,
    url: item.url,
    ...(item.linkUrl ? { link_url: item.linkUrl } : {}),
  }));

  const carousel = await prisma.carousel.update({
    where: { name },
    data: { items },
  });

  return serializeCarousel(carousel);
}
