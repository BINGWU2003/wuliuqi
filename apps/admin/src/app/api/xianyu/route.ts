import {
  removalInfo,
  detach,
  adminWrite,
  reviewListing,
  syncSettings,
  syncLogs,
  stageListings,
  stagedListings,
  listPublications,
  processPublication,
  publicationEnabled,
  publicationOptions,
  savePublishTemplate,
  recoverPublication,
} from "@wuliuqi/domain";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { handleError, ok, fail } from "@/lib/api-response";
import { requireAdminSession } from "@/lib/session";
import { platformOrigin } from "@/lib/platform-origin";
import { finishAdminWrite } from "@/lib/xianyu";
import { catalog, preview, importPreview, client } from "@/lib/xianyu";
import { suggestAttributes } from "@/lib/xianyu-attributes";

const id = z.string().regex(/^[1-9]\d{0,18}$/);
const query = z.discriminatedUnion("view", [
  z.object({
    view: z.literal("remove"),
    accountId: z.coerce.number().int().positive(),
  }),
  z.object({
    view: z.literal("logs"),
    account: z.string().max(100).optional(),
    shopId: id.optional(),
    direction: z.enum(["in", "out", "system"]).optional(),
    result: z.string().max(20).optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    page: z.coerce.number().int().positive().max(100000).default(1),
  }),
  z.object({
    view: z.literal("options"),
    accountId: z.coerce.number().int().positive().optional(),
  }),
  z.object({ view: z.literal("publications") }),
  z.object({
    view: z.literal("batch"),
    page: z.coerce.number().int().min(1).max(100),
  }),
  z.object({
    view: z.literal("catalog"),
    page: z.coerce.number().int().min(1).max(100),
  }),
  z.object({ view: z.literal("detail"), productId: id }),
  z.object({
    view: z.literal("local"),
    ignored: z.literal("1").optional(),
    shopId: id.optional(),
    page: z.coerce.number().int().min(1).max(100000),
  }),
]);
const action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("detach"), accountId: z.int().positive() }),
  z.object({
    action: z.literal("template"),
    productId: id,
    shopId: id,
    updated: z.int(),
  }),
  z.object({
    action: z.literal("recover"),
    accountId: z.int().positive(),
    version: z.int().positive(),
    productId: id.optional(),
  }),
  z.object({
    action: z.literal("publication"),
    mode: z.enum(["retry", "check"]),
    version: z.int().positive(),
    accountId: z.int().positive(),
  }),
  z.object({
    action: z.literal("suggest"),
    itemId: id,
    version: z.iso.datetime(),
  }),
  z.object({
    action: z.literal("stage"),
    productId: id,
    updated: z.int().nonnegative(),
  }),
  z.object({
    action: z.literal("review"),
    mode: z.enum(["ignore", "restore", "save", "approve"]),
    itemId: id,
    version: z.iso.datetime(),
    form: z.record(z.string(), z.unknown()).optional(),
  }),
]);

export async function GET(request: NextRequest) {
  try {
    await requireAdminSession();
    const input = query.parse(Object.fromEntries(request.nextUrl.searchParams));
    if (input.view === "remove") return ok(await removalInfo(input.accountId));
    if (input.view === "logs") return ok(await syncLogs(input));
    if (input.view === "options")
      return ok(await publicationOptions(input.accountId));
    if (input.view === "publications")
      return ok({
        view: input.view,
        result: {
          enabled: publicationEnabled(),
          list: await listPublications(),
        },
      });
    if (input.view === "batch")
      return ok(await client().products(input.page, 100));
    if (input.view === "detail") return ok(await preview(input.productId));
    const result =
      input.view === "local"
        ? await stagedListings(input.page, !!input.ignored, input.shopId)
        : await catalog(input.page);
    return ok({ view: input.view, result });
  } catch (error) {
    return handleError(error, "加载闲鱼数据失败");
  }
}

export async function POST(request: NextRequest) {
  try {
    const { id: actor } = await requireAdminSession();
    if (
      !request.headers.get("content-type")?.startsWith("application/json") ||
      (request.headers.has("origin") &&
        request.headers.get("origin") !== platformOrigin(request))
    )
      return fail("FORBIDDEN", "请从管理后台发起请求", 403);
    const input = action.parse(await request.json());
    if (input.action === "detach") {
      await adminWrite(actor, "解除闲鱼关联", input.accountId, (tx) =>
        detach(input.accountId, tx),
      );
      return ok({ saved: true });
    }
    if (input.action === "template") {
      await savePublishTemplate(input.productId, input.shopId, input.updated);
      return ok({ saved: true });
    }
    if (input.action === "recover") {
      await recoverPublication(
        input.accountId,
        input.version,
        input.productId,
        undefined,
        actor,
      );
      return ok({ recovered: true });
    }
    if (input.action === "publication") {
      if (!publicationEnabled()) return fail("DISABLED", "闲鱼写入未启用", 409);
      return ok({
        state: await processPublication(
          input.accountId,
          input.mode,
          undefined,
          input.version,
          actor,
        ),
      });
    }
    if (input.action === "suggest" && !(await syncSettings()).ai)
      return fail("DISABLED", "AI 属性建议已停用", 409);
    if (input.action === "suggest")
      return ok(await suggestAttributes(input.itemId, input.version));
    if (input.action === "review") {
      if (
        input.mode === "save" &&
        (!input.form || JSON.stringify(input.form).length > 200000)
      )
        return fail("INVALID", "暂存内容无效", 400);
      const result = await reviewListing(
        input.itemId,
        input.version,
        input.mode,
        actor,
        input.form,
      );
      return ok("id" in result ? await finishAdminWrite(result) : result);
    }
    return ok(
      await stageListings(
        await importPreview(input.productId, input.updated),
        actor,
      ),
    );
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code === "P2034" || code === "P2002")
      return fail("CONFLICT", "记录已被关联或同时更新，请刷新核对", 409);
    return handleError(error, "闲鱼导入失败");
  }
}
