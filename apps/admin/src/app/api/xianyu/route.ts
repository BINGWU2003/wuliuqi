import {
  getShopPublishOptions,
  inspectMirror,
  applyMirrorBatch,
  resolveReview,
  putTemplate,
  configuredXianyuClient,
  listLocalShops,
  restockAndPublish,
  extractPublishTemplate,
  publicationProgress,
  resumePublication,
  syncLogs,
  syncSettings,
  syncShops,
  verifyProductNow,
} from "@wuliuqi/domain";
import type { NextRequest } from "next/server";
import { scheduleTime } from "@wuliuqi/validators";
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
  z.object({
    action: z.literal("inspect"),
    id: z.int().positive(),
    live: z.boolean().optional(),
    snapshot: z.string().optional(),
  }),
  z.object({
    action: z.literal("review"),
    id: z.int().positive(),
    decision: z.enum(["dismiss", "revoke"]),
    reason: z.string().trim().min(1).max(500),
    version: z.iso.datetime(),
  }),
  z.object({
    action: z.literal("batch"),
    items: z
      .array(
        z.object({
          id: z.int().positive(),
          version: z.iso.datetime(),
          digest: z.string().length(64),
        }),
      )
      .min(1)
      .max(50),
    operation: z.enum(["repair", "publish", "down", "price"]),
    price: z.number().positive().multipleOf(0.01).max(99999999).optional(),
  }),
  z.object({
    action: z.literal("profile"),
    operation: z.enum(["save", "default", "check", "delete"]),
    id: z.string().optional(),
    version: z.int().positive().optional(),
    replacement: z.string().optional(),
    productId: id.optional(),
    shopId: id,
    name: z.string().trim().min(1).max(40),
    profile: z.unknown(),
    isDefault: z.boolean(),
  }),
  z.object({
    action: z.literal("restock"),
    id: z.int().positive(),
    version: z.iso.datetime(),
    schedule: scheduleTime.optional(),
  }),
  z.object({ action: z.literal("progress") }),
  z.object({
    action: z.literal("resume"),
    verifyOnly: z.boolean().optional(),
    id: z.uuid(),
    email: z.email().nullable().optional(),
    productId: id.optional(),
    schedule: scheduleTime.nullable().optional(),
  }),
  z.object({ action: z.literal("categories") }),
  z.object({
    action: z.literal("properties"),
    sp_biz_type: z.int(),
    channel_cat_id: z.string(),
    sub_property_id: z.string().optional(),
  }),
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

    switch (input.action) {
      case "inspect":
        return ok(await inspectMirror(input.id, input.live, input.snapshot));
      case "review":
        return ok(
          await resolveReview(
            input.id,
            actor,
            input.decision,
            input.reason,
            input.version,
          ),
        );
      case "restock":
        return ok(
          await restockAndPublish(
            input.id,
            input.version,
            actor,
            input.schedule,
          ),
        );
      case "progress":
        return ok(await publicationProgress("admin/" + actor));
      case "resume":
        return ok(await resumePublication(input.id, "admin/" + actor, input));
      case "profile":
        return ok(
          await putTemplate(
            input.shopId,
            input.name,
            input.profile,
            input.isDefault,
            input.productId,
            { ...input, actor },
          ),
        );
      case "categories":
        return ok(await configuredXianyuClient().categories(2));
      case "properties":
        return ok(
          await configuredXianyuClient().properties({
            item_biz_type: 2,
            sp_biz_type: input.sp_biz_type,
            channel_cat_id: input.channel_cat_id,
            sub_property_id: input.sub_property_id,
          }),
        );
      case "batch":
        if (input.operation === "price" && !input.price)
          return fail("PRICE", "请指定目标价", 400);
        return ok(
          await applyMirrorBatch(
            input.items,
            input.operation,
            actor,
            input.price,
          ),
        );
    }
    if (input.action === "syncShops") {
      return ok({ shops: await syncShops() });
    }
    if (input.action === "template") {
      return ok(
        await extractPublishTemplate(
          input.productId,
          input.shopId,
          input.updated,
        ),
      );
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
