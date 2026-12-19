import { z } from "zod";
import { accountAttributesSchema } from "./account";

export const permissionSchema = z.enum([
  "products",
  "shops",
  "edit",
  "publish",
  "upload",
  "sync",
  "cost",
  "email",
  "price",
  "batch",
  "delete",
]);
export type Permission = z.infer<typeof permissionSchema>;
export const permissionList = z
  .array(permissionSchema)
  .max(11)
  .refine((v) => new Set(v).size === v.length);
export const defaultPermissions: Permission[] = [
  "products",
  "shops",
  "edit",
  "publish",
  "upload",
  "sync",
];

const client_id = z.literal("wuliuqi-cli");
const device_name = z.string().trim().min(1).max(80);
const secret = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const redirect_uri = z
  .string()
  .regex(/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}\/callback$/)
  .refine((v) => URL.canParse(v) && Number(new URL(v).port) >= 1024);
export const authorizeInput = z.strictObject({
  client_id,
  device_name,
  mode: z.enum(["configure", "private"]).optional(),
  response_type: z.literal("code"),
  redirect_uri,
  state: z.string().regex(/^[A-Za-z0-9_-]{16,128}$/),
  code_challenge_method: z.literal("S256"),
  code_challenge: secret,
});
export const deviceInput = z.strictObject({ client_id, device_name });
export const tokenInput = z.discriminatedUnion("grant_type", [
  z.strictObject({
    client_id,
    grant_type: z.literal("authorization_code"),
    redirect_uri,
    code: secret,
    code_verifier: z.string().regex(/^[A-Za-z0-9._~-]{43,128}$/),
  }),
  z.strictObject({
    client_id,
    grant_type: z.literal("urn:ietf:params:oauth:grant-type:device_code"),
    device_code: secret,
  }),
  z.strictObject({
    client_id,
    grant_type: z.literal("refresh_token"),
    refresh_token: secret,
  }),
]);
export type Authorization = z.infer<typeof authorizeInput>;
export type TokenRequest = z.infer<typeof tokenInput>;

const price = z.number().positive().max(99999999).multipleOf(0.01);
const costPrice = z.number().min(0).max(99999999.99).multipleOf(0.01);
const fields = {
  title: z.string().trim().min(1).max(255),
  description: z.string().trim().min(1).max(5000),
  images: z
    .array(z.url({ protocol: /^https$/ }))
    .min(1)
    .max(30),
  price,
  attributes: accountAttributesSchema,
  status: z.union([z.literal(1), z.literal(2)]),
  showInShop: z.boolean(),
  ignored: z.boolean(),
  costPrice,
  email: z.email().nullable(),
};

export const publicationRecovery = z.strictObject({
  verifyOnly: z.boolean().optional(),
  productId: z
    .string()
    .regex(/^[1-9]\d{0,18}$/)
    .optional(),
  email: z.email().nullable().optional(),
});
export const productCreate = z.strictObject({
  templateId: z.string().min(1).optional(),
  templateVersion: z.int().positive().optional(),
  requestId: z.uuid().optional(),
  shopId: z.string().regex(/^[1-9]\d{0,18}$/),
  title: fields.title,
  description: fields.description,
  images: fields.images,
  price: fields.price,
  publishNow: z.boolean().default(false),
  showInShop: z.boolean().default(false),
  attributes: fields.attributes.optional(),
  costPrice: costPrice.optional(),
  email: z.email().nullable().optional(),
});

export const productPatch = z
  .strictObject(fields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, "请提供修改字段");

export const version = z.iso.datetime();
export const editInput = z.strictObject({ version, patch: productPatch });
export const removeInput = z.strictObject({ version });
export const changeInput = z.discriminatedUnion("action", [
  editInput.extend({ id: z.int().positive(), action: z.literal("edit") }),
  removeInput.extend({ id: z.int().positive(), action: z.literal("delete") }),
]);
export const batchInput = z
  .strictObject({ changes: z.array(changeInput).min(1).max(20) })
  .refine(
    (v) => new Set(v.changes.map((c) => c.id)).size === v.changes.length,
    "同一商品不能重复提交",
  );
export type ProductChange = z.infer<typeof changeInput>;
export const imageInput = z.strictObject({
  fileName: z.string().min(1).max(255),
  contentType: z.enum(["image/jpeg", "image/png", "image/webp", "image/gif"]),
  size: z.int().positive().max(10485760),
});
export const scanInput = z.strictObject({
  manual: z.enum(["incremental", "full"]),
});
