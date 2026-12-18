import {
  getShopPublishOptions,
  listLocalShops,
  savePublishTemplate,
  syncLogs,
  syncSettings,
  syncShops,
  verifyProductNow,
} from "@wuliuqi/domain";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { fail, handleError, ok } from "@/lib/api-response";
import { platformOrigin } from "@/lib/platform-origin";
import { requireAdminSession } from "@/lib/session";
import { preview } from "@/lib/xianyu";
import { suggestAttributesForText } from "@/lib/xianyu-attributes";

export const maxDuration = 60;

const id = z.string().regex(/^[1-9]\d{0,18}$/);
const query = z.discriminatedUnion("view", [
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
  z.object({ view: z.literal("options") }),
  z.object({ view: z.literal("shops") }),
  z.object({ view: z.literal("detail"), productId: id }),
]);

const action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("syncShops") }),
  z.object({
    action: z.literal("template"),
    productId: id,
    shopId: id,
    updated: z.int().optional(),
  }),
  z.object({
    action: z.literal("verify"),
    accountId: z.int().positive(),
  }),
  z.object({
    action: z.literal("suggest"),
    title: z.string().max(300),
    description: z.string().max(6000),
    useAi: z.boolean().optional().default(true),
  }),
]);

export async function GET(request: NextRequest) {
  try {
    await requireAdminSession();
    const input = query.parse(Object.fromEntries(request.nextUrl.searchParams));
    if (input.view === "logs") return ok(await syncLogs(input));
    if (input.view === "options") return ok(await getShopPublishOptions());
    if (input.view === "shops") return ok({ shops: await listLocalShops() });
    return ok(await preview(input.productId));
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

    if (input.action === "syncShops") {
      return ok({ shops: await syncShops() });
    }
    if (input.action === "template") {
      await savePublishTemplate(input.productId, input.shopId, input.updated);
      return ok({ saved: true });
    }
    if (input.action === "verify") {
      return ok(await verifyProductNow(input.accountId, actor));
    }
    const aiEnabled = input.useAi && (await syncSettings()).ai;
    return ok(
      await suggestAttributesForText(input.title, input.description, aiEnabled),
    );
  } catch (error) {
    return handleError(error, "闲鱼操作失败");
  }
}
