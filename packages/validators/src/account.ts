import z from "zod";
import {
  ACCOUNT_SORT,
  ACCOUNT_SORT_VALUES,
  DEFAULT_GAME_KEY,
  HOME_GAME_FILTER,
  HOME_GAME_FILTERS,
  PRODUCT_VIEW_TAB_VALUES,
  SHOP_GAME_ATTRIBUTE_FILTERS,
  XIANYU_SYNC_STATE_VALUES,
} from "@wuliuqi/types";
import type { ShopAttributeFilterQueryKey } from "@wuliuqi/types";
import {
  accountStatusFieldSchema,
  gameKeyBodyField,
  gameKeyQueryField,
  optionalNumberFromQuery,
  optionalString,
  paginationQuery,
  writableAccountStatusFieldSchema,
} from "./common";

const accountAttributeValueSchema = z.union([z.number(), z.string()]);

const shopAttributeFilterQueryKeys = [
  "mythic_min",
  "mythic_max",
  "legendary_min",
  "legendary_max",
] as const satisfies readonly ShopAttributeFilterQueryKey[];

const shopAttributeFilterNumber = optionalNumberFromQuery.pipe(
  z.number().int().min(0).optional(),
);

const shopAttributeFilterQueryFields = {
  legendary_max: shopAttributeFilterNumber,
  legendary_min: shopAttributeFilterNumber,
  mythic_max: shopAttributeFilterNumber,
  mythic_min: shopAttributeFilterNumber,
};

const optionalDateTimeFromQuery = z.preprocess(
  (value) => (value === "" || value === undefined ? undefined : value),
  z.iso
    .datetime({ offset: true })
    .transform((value) => new Date(value))
    .optional(),
);

const optionalBooleanFromQuery = z.preprocess((value) => {
  if (value === "" || value === undefined || value === "all") return undefined;
  if (value === true || value === "true") return true;
  if (value === false || value === "false") return false;
  return value;
}, z.boolean().optional());

export const accountAttributesSchema = z.record(
  z.string().trim().min(1),
  accountAttributeValueSchema,
);

export const accountListQuerySchema = z
  .object({
    ...paginationQuery,
    game_key: gameKeyQueryField,
    keyword: z
      .string()
      .trim()
      .optional()
      .transform((value) => (value ? value : undefined)),
    status: optionalNumberFromQuery.pipe(accountStatusFieldSchema.optional()),
    min_price: optionalNumberFromQuery.pipe(z.number().min(0).optional()),
    max_price: optionalNumberFromQuery.pipe(z.number().min(0).optional()),
    ...shopAttributeFilterQueryFields,
    sort: z.enum(ACCOUNT_SORT_VALUES).optional().default(ACCOUNT_SORT.latest),
  })
  .refine(
    (query) =>
      query.min_price === undefined ||
      query.max_price === undefined ||
      query.min_price <= query.max_price,
    {
      message: "最低价格不能大于最高价格",
      path: ["min_price"],
    },
  )
  .superRefine((query, context) => {
    const gameKey = query.game_key ?? DEFAULT_GAME_KEY;
    const configs = SHOP_GAME_ATTRIBUTE_FILTERS[gameKey];
    const supportedQueryKeys = new Set<ShopAttributeFilterQueryKey>(
      configs.flatMap((config) => [config.minQueryKey, config.maxQueryKey]),
    );

    for (const queryKey of shopAttributeFilterQueryKeys) {
      if (query[queryKey] !== undefined && !supportedQueryKeys.has(queryKey)) {
        context.addIssue({
          code: "custom",
          message: "当前游戏不支持该属性筛选",
          path: [queryKey],
        });
      }
    }

    for (const config of configs) {
      const min = query[config.minQueryKey];
      const max = query[config.maxQueryKey];

      if (min !== undefined && max !== undefined && min > max) {
        context.addIssue({
          code: "custom",
          message: `${config.label}最小值不能大于最大值`,
          path: [config.minQueryKey],
        });
      }
    }
  });

export type AccountListQuery = z.infer<typeof accountListQuerySchema>;

export const shopHomeAccountListQuerySchema = z
  .object({
    cursor: optionalString,
    game_key: z
      .enum(HOME_GAME_FILTERS)
      .optional()
      .default(HOME_GAME_FILTER.all),
    limit: z
      .string()
      .trim()
      .optional()
      .transform((value) => (value ? Number(value) : 12))
      .pipe(z.number().int().min(1).max(30)),
    min_price: optionalNumberFromQuery.pipe(z.number().min(0).optional()),
    max_price: optionalNumberFromQuery.pipe(z.number().min(0).optional()),
    sort: z.enum(ACCOUNT_SORT_VALUES).optional().default(ACCOUNT_SORT.latest),
  })
  .refine(
    (query) =>
      query.min_price === undefined ||
      query.max_price === undefined ||
      query.min_price <= query.max_price,
    {
      message: "最低价格不能大于最高价格",
      path: ["min_price"],
    },
  );

export type ShopHomeAccountListQuery = z.infer<
  typeof shopHomeAccountListQuerySchema
>;

export const adminAccountListQuerySchema = accountListQuerySchema
  .safeExtend({
    tab: z.enum(PRODUCT_VIEW_TAB_VALUES).optional(),
    remote_status: optionalNumberFromQuery.pipe(z.number().int().optional()),
    show_in_shop: optionalBooleanFromQuery,
    sold: optionalBooleanFromQuery,
    ignored: z.enum(["all", "true", "false"]).optional(),
    shop_id: optionalString,
    sync_state: z.enum(XIANYU_SYNC_STATE_VALUES).optional(),
    updated_from: optionalDateTimeFromQuery,
    updated_to: optionalDateTimeFromQuery,
  })
  .refine(
    (query) =>
      query.updated_from === undefined ||
      query.updated_to === undefined ||
      query.updated_from <= query.updated_to,
    {
      message: "开始日期不能晚于结束日期",
      path: ["updated_from"],
    },
  );

const shopIdSchema = z
  .string()
  .trim()
  .regex(/^[1-9]\d{0,18}$/, "请选择有效的授权闲鱼店铺");

const nullableOptionalEmail = z.preprocess(
  (value) => (value === "" ? null : value),
  z.string().trim().min(1).max(255).nullable().optional(),
);

export const adminAccountCreateSchema = z.object({
  shopId: shopIdSchema,
  gameKey: gameKeyBodyField,
  title: z.string().trim().min(1, "标题为必填项").max(255),
  description: z.string().trim().min(5, "闲鱼描述至少 5 个字符").max(5000),
  images: z
    .array(z.string().trim().min(1))
    .min(1, "请至少上传一张图片")
    .max(9, "闲鱼最多支持 9 张图片"),
  price: z.coerce.number().positive("闲鱼售价必须大于 0"),
  publishNow: z.boolean().optional().default(false),
  showInShop: z.boolean().optional().default(false),
  attributes: accountAttributesSchema.optional().default({}),
  costPrice: z.coerce.number().min(0, "成本价不能为负数").optional().default(0),
  email: nullableOptionalEmail,
});

export const adminAccountUpdateSchema = z
  .object({
    // Xianyu public fields
    title: z.string().trim().min(1, "标题为必填项").max(255).optional(),
    description: z
      .string()
      .trim()
      .min(5, "闲鱼描述至少 5 个字符")
      .max(5000)
      .optional(),
    images: z
      .array(z.string().trim().min(1))
      .min(1, "请至少上传一张图片")
      .max(9, "闲鱼最多支持 9 张图片")
      .optional(),
    price: z.coerce.number().positive("闲鱼售价必须大于 0").optional(),
    status: writableAccountStatusFieldSchema.optional(),
    expectedRemoteUpdateTime: z.coerce.number().int().nonnegative().optional(),

    // Local extension fields
    showInShop: z.boolean().optional(),
    ignored: z.boolean().optional(),
    attributes: accountAttributesSchema.optional(),
    costPrice: z.coerce.number().min(0, "成本价不能为负数").optional(),
    soldPrice: z.coerce
      .number()
      .min(0, "成交价不能为负数")
      .nullable()
      .optional(),
    email: nullableOptionalEmail,
  })
  .refine(
    (data) =>
      Object.keys(data).some((key) => key !== "expectedRemoteUpdateTime"),
    {
      message: "请至少提供一个要更新的字段",
    },
  );

export const accountStatusSchema = z.object({
  status: writableAccountStatusFieldSchema,
  expectedRemoteUpdateTime: z.coerce.number().int().nonnegative().optional(),
});

export const adminAccountSellSchema = z.object({
  soldPrice: z.preprocess(
    (value) =>
      typeof value === "string" && value.trim() !== "" ? Number(value) : value,
    z.number({ error: "请输入有效的实际成交价" }).min(0, "成交价不能为负数"),
  ),
});

export type AdminAccountListQuery = z.infer<typeof adminAccountListQuerySchema>;
export type AdminAccountCreateInput = z.infer<typeof adminAccountCreateSchema>;
export type AdminAccountUpdateInput = z.infer<typeof adminAccountUpdateSchema>;
export type AdminAccountSellInput = z.infer<typeof adminAccountSellSchema>;
