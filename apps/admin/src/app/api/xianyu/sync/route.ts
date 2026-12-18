import {
  syncDashboard,
  saveSyncOptions,
  retrySync,
  runSync,
  enqueueNotification,
  acknowledge,
} from "@wuliuqi/domain";
import { simulateAppEdit } from "@wuliuqi/xianyu";
import { z } from "zod";
import { after, type NextRequest } from "next/server";
import { requireAdminSession } from "@/lib/session";
import { platformOrigin } from "@/lib/platform-origin";
import { handleError, ok, fail } from "@/lib/api-response";
export const maxDuration = 120;
const input = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("ack"),
    key: z.string().max(200),
    version: z.iso.datetime(),
  }),
  z.object({
    action: z.literal("mock"),
    productId: z.string().regex(/^[1-9]\d{0,18}$/),
    title: z.string().trim().min(1).max(60).optional(),
    price: z.int().positive().max(9999999999).optional(),
    status: z.union([z.literal(22), z.literal(31), z.literal(33)]).optional(),
    notify: z.boolean(),
  }),
  z.object({
    action: z.literal("settings"),
    options: z.object({
      enabled: z.boolean(),
      push: z.boolean(),
      incremental: z.boolean(),
      full: z.boolean(),
      ai: z.boolean(),
      minutes: z.int().min(1).max(1440),
      retries: z.int().min(0).max(5),
    }),
  }),
  z.object({ action: z.literal("retry"), id: z.string().min(1).max(150) }),
  z.object({
    action: z.literal("scan"),
    manual: z.enum(["full", "incremental"]),
  }),
  z.object({
    action: z.literal("resolve"),
    resolution: z.object({
      productId: z.string().regex(/^[1-9]\d{0,18}$/),
      version: z.string().length(64),
      choices: z.record(z.string(), z.enum(["local", "remote"])),
    }),
  }),
]);
export async function GET() {
  try {
    await requireAdminSession();
    return ok(await syncDashboard());
  } catch (e) {
    return handleError(e, "读取同步记录失败");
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
    const data = input.parse(await request.json());
    if (data.action === "ack") await acknowledge(actor, data.key, data.version);
    else if (data.action === "mock") {
      const event = await simulateAppEdit(data);
      if (data.notify) {
        await enqueueNotification(event);
        await runSync({ pushOnly: true });
      }
    } else if (data.action === "settings") {
      await saveSyncOptions(data.options, actor);
      if (data.options.enabled)
        after(async () => {
          await runSync();
        });
    } else if (data.action === "retry") {
      await retrySync(data.id, actor);
      after(async () => {
        await runSync();
      });
    } else if (data.action === "scan")
      await runSync({ manual: data.manual, actor });
    else await runSync({ resolution: data.resolution, actor });
    return ok(await syncDashboard());
  } catch (e) {
    return handleError(e, "同步操作失败");
  }
}
