import {
  createStagedDraft,
  syncSettings,
  stageListings,
  stagedListings,
  listPublications,
  processPublication,
  publicationEnabled,
  publicationOptions,
  recoverPublication,
} from "@wuliuqi/domain";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { handleError, ok, fail } from "@/lib/api-response";
import { requireAdminSession } from "@/lib/session";
import { platformOrigin } from "@/lib/platform-origin";
import { catalog, preview, importPreview, client } from "@/lib/xianyu";
import { suggestAttributes } from "@/lib/xianyu-attributes";

const id = z.string().regex(/^[1-9]\d{0,18}$/);
const query = z.discriminatedUnion("view", [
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
    page: z.coerce.number().int().min(1).max(100000),
  }),
]);
const action = z.discriminatedUnion("action", [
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
    action: z.literal("draft"),
    suggestions: z
      .record(z.string(), z.union([z.int().nonnegative(), z.string()]))
      .optional(),
    itemId: id,
    version: z.iso.datetime(),
  }),
]);

export async function GET(request: NextRequest) {
  try {
    await requireAdminSession();
    const input = query.parse(Object.fromEntries(request.nextUrl.searchParams));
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
        ? await stagedListings(input.page)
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
    if (input.action === "draft")
      return ok(
        await createStagedDraft(
          input.itemId,
          input.version,
          input.suggestions,
          actor,
        ),
      );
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
