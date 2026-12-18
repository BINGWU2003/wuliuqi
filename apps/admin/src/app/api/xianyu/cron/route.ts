import { timingSafeEqual, createHash } from "node:crypto";
import { systemSyncFailure } from "@wuliuqi/domain";
import { runXianyuSyncWithAi } from "@/lib/xianyu-sync-runner";
export const maxDuration = 120;
const digest = (s: string) => createHash("sha256").update(s).digest();
export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (
    !secret ||
    !timingSafeEqual(
      digest(request.headers.get("authorization") ?? ""),
      digest("Bearer " + secret),
    )
  )
    return new Response(null, { status: 401 });
  try {
    return Response.json({ processed: await runXianyuSyncWithAi() });
  } catch {
    await systemSyncFailure("定时调度失败").catch(() => undefined);
    return Response.json({ error: "同步调度失败" }, { status: 503 });
  }
}
