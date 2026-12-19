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
    product_status: optionalNumberFromQuery.pipe(z.int().optional()),
    publish_status: optionalNumberFromQuery.pipe(z.int().optional()),
    review: optionalBooleanFromQuery,
    visible: optionalBooleanFromQuery,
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

export const merchantFields = z.strictObject({
  stock: z.int().min(0).max(399960).optional(),
  original_price: z.int().min(0).max(9999999900).optional(),
  outer_id: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .refine(
      (v) =>
        Array.from(v).reduce(
          (n, c) => n + (c.charCodeAt(0) > 127 ? 2 : 1),
          0,
        ) <= 64,
    )
    .optional(),
  express_fee: z.int().nonnegative().optional(),
  stuff_status: z
    .int()
    .refine((v) => [100, -1, 99, 95, 90, 80, 70, 60, 50, 0].includes(v))
    .optional(),
  white_images: z.url({ protocol: /^https?$/ }).optional(),
  service_support: z.string().max(500).optional(),
  express_way: z
    .int()
    .refine((v) => [1, 2, 3, 5].includes(v))
    .optional(),
  is_self_pickup: z.boolean().optional(),
  province: z.int().positive().optional(),
  city: z.int().positive().optional(),
  district: z.int().positive().optional(),
  sp_biz_type: z.int().positive().optional(),
  channel_cat_id: z.string().min(1).optional(),
  channel_pv: z
    .array(
      z.object({
        property_id: z.string().min(1),
        property_name: z.string().min(1),
        value_id: z.string().min(1),
        value_name: z.string().min(1),
      }),
    )
    .optional(),
  detail_images: z
    .array(
      z.object({
        src: z.url({ protocol: /^https?$/ }),
        width: z.int().positive(),
        height: z.int().positive(),
      }),
    )
    .optional(),
});
export const scheduleTime = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:00$/)
  .refine(
    (v) =>
      z.iso.datetime({ offset: true }).safeParse(v.replace(" ", "T") + "+08:00")
        .success,
    "请选择有效日期和时间",
  )
  .refine(
    (v) => Date.parse(v.replace(" ", "T") + "+08:00") > Date.now(),
    "上架时间须晚于当前时间",
  );
const money = z
  .union([z.number(), z.string().trim().min(1).transform(Number)])
  .pipe(z.number().min(0).max(99999999.99).multipleOf(0.01));
const shopIdSchema = z
  .string()
  .trim()
  .regex(/^[1-9]\d{0,18}$/, "请选择有效的授权闲鱼店铺");

const nullableOptionalEmail = z.preprocess(
  (value) => (value === "" ? null : value),
  z.string().trim().min(1).max(255).nullable().optional(),
);

export const adminAccountCreateSchema = z.strictObject({
  shopId: shopIdSchema,
  templateId: z.string().min(1).optional(),
  templateVersion: z.int().positive().optional(),
  requestId: z.uuid().optional(),
  schedule: scheduleTime.optional(),
  remark: z.string().max(2000).optional(),
  gameKey: gameKeyBodyField,
  title: z.string().trim().min(1, "标题为必填项").max(255),
  description: z.string().trim().min(1).max(5000),
  images: z
    .array(z.string().trim().min(1))
    .min(1, "请至少上传一张图片")
    .max(30, "闲管家最多支持 30 张图片"),
  price: money.pipe(z.number().positive().max(99999999)),
  publishNow: z.boolean().optional().default(false),
  showInShop: z.boolean().optional().default(false),
  attributes: accountAttributesSchema.optional().default({}),
  costPrice: money.optional(),
  email: nullableOptionalEmail,
});

export const adminAccountUpdateSchema = z
  .object({
    merchant: merchantFields.optional(),
    schedule: scheduleTime.optional(),
    remark: z.string().max(2000).optional(),
    version: z.iso.datetime().optional(),
    title: z.string().trim().min(1, "标题为必填项").max(255).optional(),
    description: z.string().trim().min(1).max(5000).optional(),
    images: z
      .array(z.string().trim().min(1))
      .min(1, "请至少上传一张图片")
      .max(30, "闲管家最多支持 30 张图片")
      .optional(),
    price: money.pipe(z.number().positive().max(99999999)).optional(),
    status: writableAccountStatusFieldSchema.optional(),
    expectedRemoteUpdateTime: z.coerce.number().int().nonnegative().optional(),

    // Local extension fields
    showInShop: z.boolean().optional(),
    ignored: z.boolean().optional(),
    attributes: accountAttributesSchema.optional(),
    costPrice: money.nullable().optional(),
    soldPrice: money.nullable().optional(),
    email: nullableOptionalEmail,
  })
  .refine(
    (data) =>
      Object.keys(data).some(
        (key) => key !== "expectedRemoteUpdateTime" && key !== "version",
      ),
    {
      message: "请至少提供一个要更新的字段",
    },
  );

export const accountStatusSchema = z.object({
  status: writableAccountStatusFieldSchema,
  expectedRemoteUpdateTime: z.coerce.number().int().nonnegative().optional(),
});

export const adminAccountSellSchema = z.object({
  saleSource: z.enum(["wechat", "xianyu", "other"]).optional(),
  soldAt: z.iso.datetime().optional(),
  remark: z.string().max(2000).optional(),
  version: z.iso.datetime().optional(),
  soldPrice: z.preprocess(
    (value) =>
      typeof value === "string" && value.trim() !== "" ? Number(value) : value,
    z
      .number({ error: "请输入有效的实际成交价" })
      .min(0, "成交价不能为负数")
      .max(99999999.99)
      .multipleOf(0.01),
  ),
});

export type AdminAccountListQuery = z.infer<typeof adminAccountListQuerySchema>;
export type AdminAccountCreateInput = z.infer<typeof adminAccountCreateSchema>;
export type AdminAccountUpdateInput = z.infer<typeof adminAccountUpdateSchema>;
export type AdminAccountSellInput = z.infer<typeof adminAccountSellSchema>;
