import { z } from "zod";
import {
  permissionList,
  authorizeInput,
  deviceInput,
  tokenInput,
  productCreate,
  editInput,
  removeInput,
  batchInput,
  imageInput,
  scanInput,
} from "@wuliuqi/validators";
const schema = (s: z.ZodType) =>
  z.toJSONSchema(s, { io: "input", target: "draft-2020-12" });
const product = z.object({
  id: z.int(),
  version: z.iso.datetime(),
  productId: z.string(),
  itemId: z.string().nullable(),
  shopId: z.string(),
  shopName: z.string(),
  serialNumber: z.string().nullable(),
  title: z.string(),
  description: z.string(),
  price: z.number(),
  status: z.int(),
  remoteStatus: z.int(),
  syncState: z.string(),
  showInShop: z.boolean(),
  ignored: z.boolean(),
  attributes: z.record(z.string(), z.unknown()),
  images: z.array(z.string()),
  xianyuUrl: z.string(),
  email: z.string().optional(),
  costPrice: z.number().optional(),
});
const status = z.object({
  id: z.uuid(),
  state: z.enum(["pending", "applied", "rejected", "revoked", "expired"]),
  expiresAt: z.iso.datetime(),
});
const approval = z.object({
  approval: status.extend({ url: z.url(), changes: z.array(z.unknown()) }),
});
const response = (description: string, s: z.ZodType) => ({
  description,
  content: { "application/json": { schema: schema(s) } },
});
function operation(
  summary: string,
  result: z.ZodType,
  body?: z.ZodType,
  parameters: object[] = [],
  success = 200,
  anonymous = false,
  review = false,
) {
  return {
    summary,
    parameters,
    ...(anonymous ? { security: [] } : {}),
    ...(body
      ? {
          requestBody: {
            required: true,
            content: { "application/json": { schema: schema(body) } },
          },
        }
      : {}),
    responses: {
      [success]: response("成功", result),
      ...(review ? { 202: response("等待本人在网页确认", approval) } : {}),
      default: response(
        "错误",
        z.object({
          error: z.string(),
          message: z.string().optional(),
          error_description: z.string().optional(),
        }),
      ),
    },
  };
}
const id = [
  {
    name: "id",
    in: "path",
    required: true,
    schema: { type: "integer", minimum: 1 },
  },
];
const page = [
  "page",
  "limit",
  "tab",
  "shop_id",
  "sync_state",
  "keyword",
  "status",
  "sort",
  "min_price",
  "max_price",
  "updated_from",
  "updated_to",
].map((name) => ({ name, in: "query", schema: { type: "string" } }));
const changed = z.object({
  product: z.union([product, product.pick({ id: true, version: true })]),
});
export const openApi = {
  openapi: "3.1.0",
  info: {
    title: "五六七商品开放 API",
    version: "1.0.0",
    description:
      "公共客户端 wuliuqi-cli。浏览器打开 /cli/authorize，传入 Authorization 参数。回调仅允许 http://127.0.0.1:端口/callback。价格为元，状态 1 上架、2 下架、3 已售。",
  },
  servers: [{ url: "/api/v1" }],
  components: {
    securitySchemes: { bearer: { type: "http", scheme: "bearer" } },
    schemas: {
      Authorization: schema(authorizeInput),
      Product: schema(product),
    },
  },
  security: [{ bearer: [] }],
  paths: {
    "/oauth/prepare": {
      post: operation(
        "登记本机浏览器登录请求",
        z.object({ prepared: z.boolean() }),
        authorizeInput,
      ),
    },
    "/oauth/device": {
      post: operation(
        "申请设备码",
        z.object({
          device_code: z.string(),
          user_code: z.string(),
          verification_uri: z.url(),
          expires_in: z.int(),
          interval: z.int(),
        }),
        deviceInput,
        [],
        200,
        true,
      ),
    },
    "/oauth/token": {
      post: operation(
        "授权码、设备码兑换或刷新",
        z.object({
          access_token: z.string(),
          refresh_token: z.string(),
          token_type: z.literal("Bearer"),
          expires_in: z.int(),
          private_read: z.boolean(),
        }),
        tokenInput,
        [],
        200,
        true,
      ),
    },
    "/oauth/revoke": {
      post: operation("撤销当前设备", z.object({ revoked: z.boolean() })),
    },
    "/me": {
      get: operation(
        "当前授权",
        z.object({
          actor: z.int(),
          deviceId: z.uuid(),
          privateRead: z.boolean(),
          permissions: permissionList,
        }),
      ),
    },
    "/products": {
      get: operation(
        "商品分页",
        z.object({
          list: z.array(product),
          pagination: z.object({
            page: z.int(),
            limit: z.int(),
            total: z.int(),
            totalPages: z.int(),
          }),
        }),
        undefined,
        page,
      ),
      post: operation(
        "新建闲鱼商品（指定 shopId，默认创建草稿，publishNow=true 时立即发布）",
        changed,
        productCreate,
        [],
        201,
      ),
    },
    "/products/{id}": {
      get: operation("商品详情", product, undefined, id),
      patch: operation(
        "编辑或上下架，含价格需确认",
        changed,
        editInput,
        id,
        200,
        false,
        true,
      ),
      delete: operation("申请删除账号", approval, removeInput, id, 202),
    },
    "/products/batch": {
      post: operation(
        "预览并申请批量修改或删除",
        approval,
        batchInput,
        [],
        202,
      ),
    },
    "/approvals/{id}": {
      get: operation("查询确认状态", status, undefined, [
        {
          name: "id",
          in: "path",
          required: true,
          schema: { type: "string", format: "uuid" },
        },
      ]),
    },
    "/shops": {
      get: operation(
        "授权店铺",
        z.array(
          z.object({
            authorize_id: z.string(),
            user_name: z.string(),
            shop_name: z.string().nullish(),
            is_valid: z.boolean(),
          }),
        ),
      ),
    },
    "/images": {
      post: operation(
        "申请单张图片临时上传凭证",
        z.object({
          key: z.string(),
          url: z.string(),
          bucket: z.string(),
          region: z.string(),
          size: z.int(),
          contentType: z.string(),
          startTime: z.int(),
          expiredTime: z.int(),
          credentials: z.object({
            tmpSecretId: z.string(),
            tmpSecretKey: z.string(),
            sessionToken: z.string(),
          }),
        }),
        imageInput,
      ),
    },
    "/sync": {
      get: operation(
        "同步概况",
        z.object({
          enabled: z.boolean(),
          writeEnabled: z.boolean(),
          queued: z.int(),
          verifyingCount: z.int(),
          cursor: z.int(),
          fullDay: z.string(),
          errors: z.array(z.unknown()),
        }),
      ),
      post: operation("手动核对", z.object({ processed: z.int() }), scanInput),
    },
  },
};
