import { type NextRequest } from "next/server";
import { z } from "zod";
import {
  approvalStatus,
  audit,
  bearer,
  configuredXianyuClient,
  DomainError,
  exchangeToken,
  getAdminAccountById,
  issueDeviceCode,
  listAdminAccounts,
  openCreate,
  openResume,
  publicationProgress,
  listPublishTemplates,
  openProduct,
  prepareLogin,
  requirePermission,
  revokeDevice,
  submitChanges,
  syncDashboard,
  type Caller,
} from "@wuliuqi/domain";
import {
  adminAccountListQuerySchema,
  authorizeInput,
  batchInput,
  deviceInput,
  editInput,
  imageInput,
  removeInput,
  scanInput,
  tokenInput,
} from "@wuliuqi/validators";
import { createUploadCredential } from "@wuliuqi/storage";
import { openApi } from "@/lib/open-api";
import { runXianyuSyncWithAi } from "@/lib/xianyu-sync-runner";
import { platformOrigin } from "@/lib/platform-origin";

export const maxDuration = 120;

const json = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      ...(status === 401 ? { "WWW-Authenticate": "Bearer" } : {}),
    },
  });

async function body(r: NextRequest, form = false) {
  const type = r.headers.get("content-type")?.split(";")[0]?.trim();
  if (form && type === "application/x-www-form-urlencoded")
    return Object.fromEntries(new URLSearchParams(await r.text()));
  if (type !== "application/json")
    throw new DomainError("invalid_request", "请提交 JSON", 415);
  return r.json();
}

async function route(
  r: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path } = await params;
  const key = path.join("/");
  const get = r.method === "GET",
    post = r.method === "POST",
    oauth = key.startsWith("oauth/");
  let who: Caller | undefined;
  let requestId: string | undefined;
  let action = "访问接口";
  try {
    if (get && key === "openapi.json") return json(openApi);
    if (post && key === "oauth/device") {
      const data = deviceInput.parse(await body(r, true));
      return json(await issueDeviceCode(data.device_name, platformOrigin(r)));
    }
    if (post && key === "oauth/token")
      return json(await exchangeToken(tokenInput.parse(await body(r, true))));
    who = await bearer(r.headers.get("authorization"));
    const respond = async (name: string, data: unknown, id?: number) => {
      await audit(who!, name, "成功", undefined, id);
      return json(data);
    };
    if (post && key === "oauth/revoke") {
      await revokeDevice(who.actor, who.deviceId);
      return json({ revoked: true });
    }
    if (post && key === "oauth/prepare")
      return json(await prepareLogin(who, authorizeInput.parse(await body(r))));
    if (key === "sync") requirePermission(who, "sync");
    if (key === "shops") requirePermission(who, "shops");
    if (key === "images") requirePermission(who, "upload");
    if (get && path[0] === "products") requirePermission(who, "products");
    const visible = (p: { id: number; version: string }) =>
      who!.permissions.includes("products")
        ? p
        : { id: p.id, version: p.version };
    if (get && key === "me") return respond("查询授权", who);
    if (get && key === "products") {
      action = "商品列表";
      const q = adminAccountListQuerySchema.parse(
        Object.fromEntries(r.nextUrl.searchParams),
      );
      const result = await listAdminAccounts(
        q,
        who.permissions.includes("email"),
      );
      const read = who.permissions;
      return respond(action, {
        list: result.list.map((a) => openProduct(a, read)),
        pagination: result.pagination,
      });
    }
    if (get && key === "templates") {
      requirePermission(who, "shops");
      const shopId = z
        .string()
        .regex(/^[1-9]\d{0,18}$/)
        .parse(r.nextUrl.searchParams.get("shopId"));
      const templates = (await listPublishTemplates())
        .filter((t) => t.shopId === shopId && t.validity === "valid")
        .map(({ id, name, version, isDefault }) => ({
          id,
          name,
          version,
          isDefault,
        }));
      return respond("查询商品模板", templates);
    }
    if (get && key === "publications") {
      requirePermission(who, "edit");
      const q = z
        .uuid()
        .optional()
        .parse(r.nextUrl.searchParams.get("requestId") ?? undefined);
      const rows = await publicationProgress("device/" + who.deviceId, q);
      return respond(
        "查询发布记录",
        rows.map(({ message, productId, title, ...row }) => ({
          ...row,
          ...(who!.permissions.includes("products")
            ? { productId, title }
            : {}),
          ...(message ? { message: "请核对发布步骤后继续" } : {}),
        })),
      );
    }
    if (
      post &&
      path.length === 3 &&
      path[0] === "publications" &&
      path[2] === "resume"
    ) {
      action = "恢复发布";
      const product = await openResume(
        who,
        z.uuid().parse(path[1]),
        await body(r),
      );
      return json({ product: visible(product) });
    }
    if (get && key === "shops")
      return respond(
        "查询店铺",
        (await configuredXianyuClient().shops()).map(
          ({
            authorize_id,
            user_name,
            shop_name,
            is_valid,
            authorize_expires,
          }) => ({
            authorize_id,
            user_name,
            shop_name,
            is_valid,
            authorize_expires,
          }),
        ),
      );
    if (get && key === "sync") {
      const {
        queued,
        verifyingCount,
        writeEnabled,
        options,
        cursor,
        fullDay,
        errors,
      } = await syncDashboard();
      return respond("同步概况", {
        queued,
        verifyingCount,
        writeEnabled,
        enabled: options.enabled,
        cursor,
        fullDay,
        errors: errors.map((t) => ({
          productId: t.productId,
          message: t.message,
        })),
      });
    }
    if (post && key === "sync")
      return respond("手动扫描", {
        processed: await runXianyuSyncWithAi({
          ...scanInput.parse(await body(r)),
          actor: who.actor,
        }),
      });
    if (post && key === "images") {
      action = "申请图片上传";
      const input = imageInput.parse(await body(r));
      return respond(
        action,
        await createUploadCredential({ ...input, folder: "accounts" }),
      );
    }
    if (get && path.length === 2 && path[0] === "approvals")
      return respond(
        "查询确认结果",
        await approvalStatus(who, z.uuid().parse(path[1])),
      );
    if (post && key === "products") {
      action = "创建商品";
      const input = z
        .looseObject({ requestId: z.uuid().optional() })
        .parse(await body(r));
      requestId = input.requestId ?? crypto.randomUUID();
      const product = await openCreate(who, { ...input, requestId });
      return json({ product: visible(product), requestId }, 201);
    }
    const batch = post && key === "products/batch";
    const item =
      path.length === 2 &&
      path[0] === "products" &&
      /^[1-9]\d*$/.test(path[1]!);
    if (item || batch) {
      const id = batch ? 0 : z.int().positive().parse(Number(path[1]));
      if (get) {
        action = "查询商品";
        const a = await getAdminAccountById(id);
        if (!a) throw new DomainError("NOT_FOUND", "商品不存在", 404);
        return respond(action, openProduct(a, who.permissions), id);
      }
      if (batch || r.method === "PATCH" || r.method === "DELETE") {
        action = batch
          ? "批量申请"
          : r.method === "PATCH"
            ? "修改商品"
            : "删除申请";
        const data = await body(r);
        const result = await submitChanges(
          who,
          batch
            ? batchInput.parse(data).changes
            : r.method === "PATCH"
              ? [{ id, action: "edit", ...editInput.parse(data) }]
              : [{ id, action: "delete", ...removeInput.parse(data) }],
          batch,
        );
        if ("approval" in result)
          return json(
            {
              approval: {
                ...result.approval,
                url: new URL(
                  "/dashboard/platform?approval=" + result.approval.id,
                  platformOrigin(r),
                ).href,
              },
            },
            202,
          );
        return json({ product: visible(result.product!) });
      }
    }
    throw new DomainError("NOT_FOUND", "接口不存在", 404);
  } catch (e) {
    const known = e instanceof DomainError;
    const bad = e instanceof z.ZodError || e instanceof SyntaxError;
    const stale = (e as { code?: string })?.code === "P2034";
    const error = known
      ? e.code
      : bad
        ? "invalid_request"
        : stale
          ? "STALE"
          : "server_error";
    if (who) await audit(who, action, error).catch(() => undefined);
    const message = known
      ? e.message
      : bad
        ? "请求参数不符合接口约定"
        : stale
          ? "记录已变化，请刷新"
          : "请求失败，请核对后台记录";
    return json(
      oauth
        ? { error, error_description: message }
        : { error, message, requestId },
      known ? e.status : bad ? 400 : stale ? 409 : 500,
    );
  }
}
export { route as GET, route as POST, route as PATCH, route as DELETE };
