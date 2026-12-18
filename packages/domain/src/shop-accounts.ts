import type { Prisma } from "@prisma/client";
import {
  ACCOUNT_SORT,
  ACCOUNT_STATUS,
  DEFAULT_GAME_KEY,
  GAME_KEY,
  SHOP_GAME_ATTRIBUTE_FILTERS,
  XIANYU_REMOTE_STATUS,
} from "@wuliuqi/types";
import type {
  AccountSort,
  GameKey,
  PublicShopAccount,
  ShopAccount,
  ShopAccountListResult,
  ShopHomeAccountListResult,
} from "@wuliuqi/types";
import type {
  AccountListQuery,
  ShopHomeAccountListQuery,
} from "@wuliuqi/validators";
import { prisma } from "@wuliuqi/db";
import { normalizeGameKey } from "./games";
import {
  serializeGameAttributeDefinition,
  serializeShopAccount,
} from "./serializers";

const CODM_GAME_KEY: GameKey = DEFAULT_GAME_KEY;
const HOME_RECENT_MONTHS = 3;

const SHOP_VISIBLE_WHERE: Prisma.XianyuProductWhereInput = {
  showInShop: true,
  ignored: false,
  remoteStatus: XIANYU_REMOTE_STATUS.listed,
  soldAt: null,
};

type HomeSort = AccountSort;

type HomeCursor = {
  createdAt: string;
  gameKey: GameKey;
  id: number;
  price?: number;
  sort?: HomeSort;
};

function stripShopAccountEmail(account: ShopAccount): PublicShopAccount {
  const { email: _email, ...publicAccount } = account;

  return publicAccount;
}

async function listAttributeDefinitions(gameKey: GameKey) {
  const definitions = await prisma.gameAttributeDefinition.findMany({
    where: {
      gameKey,
      deletedAt: null,
    },
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
  });

  return definitions.map(serializeGameAttributeDefinition);
}

function recentCreatedAfter(months = HOME_RECENT_MONTHS) {
  const createdAfter = new Date();

  createdAfter.setMonth(createdAfter.getMonth() - months);

  return createdAfter;
}

function decodeHomeCursor(cursor?: string): HomeCursor | null {
  if (!cursor) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(cursor, "base64url").toString("utf8"),
    ) as Partial<HomeCursor>;

    if (
      typeof parsed.createdAt === "string" &&
      parsed.gameKey === GAME_KEY.codm &&
      typeof parsed.id === "number" &&
      Number.isSafeInteger(parsed.id)
    ) {
      return {
        createdAt: parsed.createdAt,
        gameKey: parsed.gameKey,
        id: parsed.id,
        price: parsed.price,
        sort: parsed.sort,
      };
    }
  } catch {
    return null;
  }

  return null;
}

function encodeHomeCursor(account: PublicShopAccount, sort: HomeSort) {
  if (!account.createdAt) {
    return undefined;
  }

  return Buffer.from(
    JSON.stringify({
      createdAt: account.createdAt,
      gameKey: account.gameKey,
      id: account.id,
      price: account.price,
      sort,
    }),
    "utf8",
  ).toString("base64url");
}

function homeCursorWhere(
  cursor: HomeCursor | null,
  sort: HomeSort,
): Prisma.XianyuProductWhereInput {
  if (!cursor) {
    return {};
  }

  if (cursor.sort && cursor.sort !== sort) {
    return {};
  }

  const cursorDate = new Date(cursor.createdAt);
  const conditions: Prisma.XianyuProductWhereInput[] =
    sort === ACCOUNT_SORT.priceAsc || sort === ACCOUNT_SORT.priceDesc
      ? homePriceCursorConditions({
          cursor,
          cursorDate,
          sort,
        })
      : [{ createdAt: { lt: cursorDate } }];

  if (sort !== ACCOUNT_SORT.latest) {
    return conditions.length > 0 ? { OR: conditions } : {};
  }

  conditions.push({
    createdAt: cursorDate,
    id: { lt: cursor.id },
  });

  return { OR: conditions };
}

function homePriceCursorConditions({
  cursor,
  cursorDate,
  sort,
}: {
  cursor: HomeCursor;
  cursorDate: Date;
  sort: Extract<
    HomeSort,
    typeof ACCOUNT_SORT.priceAsc | typeof ACCOUNT_SORT.priceDesc
  >;
}) {
  if (typeof cursor.price !== "number" || !Number.isFinite(cursor.price)) {
    return [];
  }

  const priceCondition =
    sort === ACCOUNT_SORT.priceAsc
      ? { price: { gt: cursor.price } }
      : { price: { lt: cursor.price } };
  const conditions: Prisma.XianyuProductWhereInput[] = [
    priceCondition,
    {
      price: cursor.price,
      createdAt: { lt: cursorDate },
    },
  ];

  conditions.push({
    price: cursor.price,
    createdAt: cursorDate,
    id: { lt: cursor.id },
  });

  return conditions;
}

function homeOrderBy(
  sort: HomeSort,
): Prisma.XianyuProductOrderByWithRelationInput[] {
  if (sort === ACCOUNT_SORT.priceAsc) {
    return [{ price: "asc" }, { createdAt: "desc" }, { id: "desc" }];
  }

  if (sort === ACCOUNT_SORT.priceDesc) {
    return [{ price: "desc" }, { createdAt: "desc" }, { id: "desc" }];
  }

  return [{ createdAt: "desc" }, { id: "desc" }];
}

function shopAttributeWhere(
  query: AccountListQuery,
  gameKey: GameKey,
): Prisma.XianyuProductWhereInput[] {
  return SHOP_GAME_ATTRIBUTE_FILTERS[gameKey].flatMap((config) => {
    const min = query[config.minQueryKey];
    const max = query[config.maxQueryKey];

    if (min === undefined && max === undefined) {
      return [];
    }

    return [
      {
        attributes: {
          path: [config.attributeKey],
          ...(min !== undefined ? { gte: min } : {}),
          ...(max !== undefined ? { lte: max } : {}),
        },
      },
    ];
  });
}

export async function listShopHomeAccounts(
  query: Partial<ShopHomeAccountListQuery> & { limit: number; months?: number },
): Promise<ShopHomeAccountListResult> {
  const limit = query.limit;
  const cursor = decodeHomeCursor(query.cursor);
  const createdAfter = recentCreatedAfter(query.months);
  const sort = query.sort ?? ACCOUNT_SORT.latest;
  const gameKey = normalizeGameKey(
    query.game_key === "all" ? undefined : query.game_key,
  );
  const priceWhere =
    query.min_price !== undefined || query.max_price !== undefined
      ? {
          price: {
            gte: query.min_price,
            lte: query.max_price,
          },
        }
      : {};

  const [definitions, rows] = await Promise.all([
    listAttributeDefinitions(gameKey),
    prisma.xianyuProduct.findMany({
      where: {
        ...SHOP_VISIBLE_WHERE,
        createdAt: { gte: createdAfter },
        ...priceWhere,
        ...homeCursorWhere(cursor, sort),
      },
      orderBy: homeOrderBy(sort),
      take: limit + 1,
    }),
  ]);
  const hasMore = rows.length > limit;
  const list = rows
    .slice(0, limit)
    .map((product) =>
      stripShopAccountEmail(
        serializeShopAccount(product, definitions, gameKey),
      ),
    );
  const lastAccount = list.at(-1);

  return {
    list,
    ...(hasMore && lastAccount
      ? { nextCursor: encodeHomeCursor(lastAccount, sort) }
      : {}),
  };
}

export async function listShopAccounts(
  query: AccountListQuery,
): Promise<ShopAccountListResult> {
  const gameKey = normalizeGameKey(query.game_key);
  const page = query.page;
  const limit = query.limit;
  const andConditions: Prisma.XianyuProductWhereInput[] = [];

  if (query.status === ACCOUNT_STATUS.sold) {
    andConditions.push({
      ignored: false,
      serialNumber: { not: null },
      OR: [
        { remoteStatus: XIANYU_REMOTE_STATUS.sold },
        { soldAt: { not: null } },
      ],
    });
  } else if (query.status === ACCOUNT_STATUS.unlisted) {
    andConditions.push({
      ignored: false,
      serialNumber: { not: null },
      soldAt: null,
      remoteStatus: {
        notIn: [XIANYU_REMOTE_STATUS.listed, XIANYU_REMOTE_STATUS.sold],
      },
    });
  } else {
    andConditions.push(SHOP_VISIBLE_WHERE);
  }

  if (query.min_price !== undefined || query.max_price !== undefined) {
    andConditions.push({
      price: {
        gte: query.min_price,
        lte: query.max_price,
      },
    });
  }

  if (query.keyword) {
    andConditions.push({
      OR: [
        { title: { contains: query.keyword } },
        { serialNumber: { contains: query.keyword } },
      ],
    });
  }

  andConditions.push(...shopAttributeWhere(query, gameKey));

  const where: Prisma.XianyuProductWhereInput = { AND: andConditions };
  const orderBy: Prisma.XianyuProductOrderByWithRelationInput =
    query.sort === ACCOUNT_SORT.priceAsc
      ? { price: "asc" }
      : query.sort === ACCOUNT_SORT.priceDesc
        ? { price: "desc" }
        : { updatedAt: "desc" };

  const [total, products, attributeDefinitions] = await Promise.all([
    prisma.xianyuProduct.count({ where }),
    prisma.xianyuProduct.findMany({
      where,
      orderBy,
      skip: (page - 1) * limit,
      take: limit,
    }),
    listAttributeDefinitions(gameKey),
  ]);

  return {
    list: products.map((product) =>
      stripShopAccountEmail(
        serializeShopAccount(product, attributeDefinitions, gameKey),
      ),
    ),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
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

export async function getShopAccountById(
  id: number,
  gameKeyInput: string | null = CODM_GAME_KEY,
): Promise<ShopAccount | null> {
  const gameKey = normalizeGameKey(gameKeyInput);
  const [product, attributeDefinitions] = await Promise.all([
    prisma.xianyuProduct.findFirst({
      where: {
        id,
        ignored: false,
        OR: [{ showInShop: true }, { serialNumber: { not: null } }],
      },
    }),
    listAttributeDefinitions(gameKey),
  ]);

  return product
    ? serializeShopAccount(product, attributeDefinitions, gameKey)
    : null;
}

export async function listShopRecentAccountsByGame(
  gameKeyInput: GameKey,
  options: { limit?: number; months?: number } = {},
): Promise<PublicShopAccount[]> {
  const gameKey = normalizeGameKey(gameKeyInput);
  const limit = options.limit ?? 6;
  const months = options.months ?? 3;
  const createdAfter = new Date();

  createdAfter.setMonth(createdAfter.getMonth() - months);

  const [products, attributeDefinitions] = await Promise.all([
    prisma.xianyuProduct.findMany({
      where: {
        ...SHOP_VISIBLE_WHERE,
        createdAt: {
          gte: createdAfter,
        },
      },
      orderBy: { createdAt: "desc" },
      take: limit,
    }),
    listAttributeDefinitions(gameKey),
  ]);

  return products.map((product) =>
    stripShopAccountEmail(
      serializeShopAccount(product, attributeDefinitions, gameKey),
    ),
  );
}
