import {
  applyProductEnrichment,
  bulkUpdateProductsLocal,
  getProductTextForEnrichment,
  listBatchEnrichTargets,
} from "@wuliuqi/domain";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { fail, handleError, ok } from "@/lib/api-response";
import { platformOrigin } from "@/lib/platform-origin";
import { requireAdminSession } from "@/lib/session";
import { suggestAttributesForText } from "@/lib/xianyu-attributes";

export const maxDuration = 60;

const scopeQuerySchema = z.object({
  scope: z
    .enum(["pending_shop", "missing_attrs", "all_listed"])
    .default("pending_shop"),
});

const postSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("enrichOne"),
    accountId: z.int().positive(),
    useAi: z.boolean().optional().default(true),
    autoShowInShop: z.boolean().optional().default(true),
    requireAttributes: z.boolean().optional().default(true),
    overwriteAttributes: z.boolean().optional().default(false),
  }),
  z.object({
    action: z.literal("bulkUpdate"),
    accountIds: z.array(z.int().positive()).min(1).max(200),
    operation: z.enum(["show_in_shop", "hide_from_shop", "ignore", "unignore"]),
  }),
]);

export async function GET(request: NextRequest) {
  try {
    await requireAdminSession();
    const { scope } = scopeQuerySchema.parse(
      Object.fromEntries(request.nextUrl.searchParams),
    );
    return ok(await listBatchEnrichTargets(scope));
  } catch (error) {
    return handleError(error, "获取待处理商品列表失败");
  }
}

export async function POST(request: NextRequest) {
  try {
    const { id: actor } = await requireAdminSession();
    if (
      !request.headers.get("content-type")?.startsWith("application/json") ||
      (request.headers.has("origin") &&
        request.headers.get("origin") !== platformOrigin(request))
    ) {
      return fail("FORBIDDEN", "请从管理后台发起请求", 403);
    }

    const input = postSchema.parse(await request.json());

    if (input.action === "bulkUpdate") {
      return ok(
        await bulkUpdateProductsLocal(input.accountIds, input.operation, actor),
      );
    }

    const product = await getProductTextForEnrichment(input.accountId);
    const { merged } = await suggestAttributesForText(
      product.title,
      product.description,
      input.useAi,
    );

    const result = await applyProductEnrichment(
      input.accountId,
      merged,
      {
        autoShowInShop: input.autoShowInShop,
        requireAttributes: input.requireAttributes,
        overwriteAttributes: input.overwriteAttributes,
        source: "batch",
      },
      actor,
    );

    return ok(result);
  } catch (error) {
    return handleError(error, "批量处理失败");
  }
}
