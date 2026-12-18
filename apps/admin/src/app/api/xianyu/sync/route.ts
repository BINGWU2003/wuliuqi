import {
  acknowledge,
  retrySync,
  saveSyncOptions,
  syncDashboard,
} from "@wuliuqi/domain";
import { z } from "zod";
import { after, type NextRequest } from "next/server";
import { fail, handleError, ok } from "@/lib/api-response";
import { platformOrigin } from "@/lib/platform-origin";
import { requireAdminSession } from "@/lib/session";
import { runXianyuSyncWithAi } from "@/lib/xianyu-sync-runner";

export const maxDuration = 120;

const input = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("ack"),
    key: z.string().max(200),
    version: z.iso.datetime(),
  }),
  z.object({
    action: z.literal("settings"),
    options: z.object({
      enabled: z.boolean(),
      push: z.boolean(),
      incremental: z.boolean(),
      full: z.boolean(),
      ai: z.boolean(),
      autoShowInShop: z.boolean().optional().default(false),
      minutes: z.int().min(1).max(1440),
      retries: z.int().min(0).max(3),
    }),
  }),
  z.object({ action: z.literal("retry"), id: z.string().min(1).max(150) }),
  z.object({
    action: z.literal("scan"),
    manual: z.enum(["full", "incremental"]),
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
    else if (data.action === "settings") {
      await saveSyncOptions(data.options, actor);
      if (data.options.enabled)
        after(async () => {
          await runXianyuSyncWithAi();
        });
    } else if (data.action === "retry") {
      await retrySync(data.id, actor);
      after(async () => {
        await runXianyuSyncWithAi();
      });
    } else if (data.action === "scan") {
      await runXianyuSyncWithAi({ manual: data.manual, actor });
    }
    return ok(await syncDashboard());
  } catch (e) {
    return handleError(e, "同步操作失败");
  }
}
