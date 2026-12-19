import { z } from "zod";
import type { ProductDetail } from "./index";

const profileFields = z.object({
  item_biz_type: z.literal(2),
  sp_biz_type: z
    .int()
    .refine(
      (v) =>
        [
          1, 2, 3, 8, 9, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 27, 28, 29, 30,
          31, 33, 99,
        ].includes(v),
      "无效行业",
    ),
  channel_cat_id: z.string().trim().min(1),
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
  express_fee: z.int().nonnegative().default(0),
  stuff_status: z
    .int()
    .refine(
      (v) => [100, -1, 99, 95, 90, 80, 70, 60, 50, 0].includes(v),
      "无效成色",
    )
    .optional(),
  stock: z.int().min(1).max(399960).optional(),
  shops: z
    .array(
      z.object({
        authorize_id: z.string().regex(/^[1-9]\d*$/),
        province: z.int().positive(),
        city: z.int().positive(),
        district: z.int().positive(),
        service_support: z.string().optional(),
        express_way: z
          .union([z.literal(1), z.literal(2), z.literal(3), z.literal(5)])
          .optional(),
        is_self_pickup: z.boolean().optional(),
      }),
    )
    .min(1),
});
export const templateDraft = profileFields
  .omit({ stock: true, shops: true })
  .partial()
  .extend({
    shops: z
      .array(
        profileFields.shape.shops.element
          .partial()
          .required({ authorize_id: true }),
      )
      .length(1),
  });
export const publicationProfile = profileFields.refine(
  (p) => new Set(p.shops.map((s) => s.authorize_id)).size === p.shops.length,
  "店铺重复",
);

export type PublicationProfile = z.infer<typeof publicationProfile>;
export function profileFromDetail(
  product: ProductDetail,
  shops: { authorize_id: string; user_name: string; is_valid: boolean }[],
) {
  const profile = publicationProfile.safeParse({
    ...product,
    stock: 1,
    channel_pv: product.channel_pv ?? undefined,
    stuff_status: product.stuff_status ?? undefined,
    shops: product.publish_shop?.map((row) => {
      const matches = shops.filter((s) => s.user_name === row.user_name);
      const shop = matches.length === 1 ? matches[0] : undefined;
      return {
        authorize_id: shop?.is_valid ? shop.authorize_id : undefined,
        province: row.province,
        city: row.city,
        district: row.district,
        service_support: row.service_support ?? undefined,
        express_way: row.express_way || undefined,
        is_self_pickup: row.is_self_pickup ?? undefined,
      };
    }),
  });
  return profile.success ? profile.data : null;
}
export type ListingContent = {
  title: string;
  description: string;
  images: string[];
  price: number;
  original_price?: number;
  outer_id?: string;
  white_images?: string;
  detail_images?: { src: string; width: number; height: number }[];
};

export function plainDescription(html: string) {
  return html
    .replace(/<br\s*\/?>|<\/(?:p|div|li)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(
      /&(?:lt|gt|amp|quot|nbsp|#39);/g,
      (entity) =>
        ({
          "&lt;": "<",
          "&gt;": ">",
          "&amp;": "&",
          "&quot;": '"',
          "&nbsp;": " ",
          "&#39;": "'",
        })[entity] ?? entity,
    )
    .trim();
}
function length(text: string) {
  return Array.from(text).reduce(
    (n, c) => n + (c.charCodeAt(0) > 127 ? 2 : 1),
    0,
  );
}
export function publicContent(input: ListingContent) {
  const title = input.title.trim();
  const content = plainDescription(input.description);
  const images = input.images;
  const price = Math.round(input.price * 100);
  if (!title || length(title) > 60)
    throw new Error("闲鱼标题需为 1–60 个字符，中文按两个字符计算");
  if (length(content) < 5 || length(content) > 5000 || /<[^>]+>/.test(content))
    throw new Error("闲鱼描述需为 5–5000 个纯文本字符，中文按两个字符计算");
  if (
    !images.length ||
    images.length > 30 ||
    images.some(
      (url) => !z.url({ protocol: /^https?$/ }).safeParse(url).success,
    )
  )
    throw new Error("闲鱼需 1–30 张公网图片");
  if (
    !Number.isSafeInteger(price) ||
    price <= 0 ||
    price > 9999999900 ||
    Math.abs(input.price * 100 - price) > 1e-5
  )
    throw new Error("闲鱼价格必须为正数，最多两位小数");
  return { title, content, images, price };
}
export function createPayload(
  input: ListingContent,
  profile: PublicationProfile,
  shops: { authorize_id: string; is_valid: boolean; user_name: string }[],
) {
  const {
    shops: targets,
    stock,
    ...category
  } = publicationProfile.parse(profile);
  const { price, ...content } = publicContent(input);
  const publish_shop = targets.map(({ authorize_id, ...area }) => {
    const match = shops.find(
      (shop) => shop.authorize_id === authorize_id && shop.is_valid,
    );
    if (!match) throw new Error("发布店铺未授权或已过期");
    return {
      ...area,
      user_name: match.user_name,
      ...content,
      ...(input.white_images
        ? { white_images: z.url().parse(input.white_images) }
        : {}),
    };
  });
  return {
    ...category,
    price,
    stock: stock ?? 1,
    publish_shop,
    ...(input.original_price !== undefined
      ? {
          original_price: z
            .int()
            .min(0)
            .max(9999999900)
            .parse(input.original_price),
        }
      : {}),
    ...(input.outer_id
      ? {
          outer_id: z
            .string()
            .refine((x) => length(x) <= 64)
            .parse(input.outer_id),
        }
      : {}),
    ...(input.detail_images ? { detail_images: input.detail_images } : {}),
  };
}
