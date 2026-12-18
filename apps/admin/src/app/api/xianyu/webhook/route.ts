import { after, type NextRequest } from "next/server";
import { enqueueNotification, systemSyncFailure } from "@wuliuqi/domain";
import { verifyNotification } from "@wuliuqi/xianyu";
import { runXianyuSyncWithAi } from "@/lib/xianyu-sync-runner";
export const maxDuration = 120;
export async function POST(request: NextRequest) {
  let event;
  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw) > 65536) throw new Error();
    event = verifyNotification(request.nextUrl.searchParams, raw);
  } catch {
    await systemSyncFailure("推送校验失败").catch(() => undefined);
    return Response.json(
      { result: "fail", msg: "推送校验失败" },
      { status: 400 },
    );
  }
  try {
    if (await enqueueNotification(event))
      after(async () => {
        await runXianyuSyncWithAi({ pushOnly: true });
      });
    return Response.json({ result: "success", msg: "接收成功" });
  } catch {
    await systemSyncFailure("暂时无法入库").catch(() => undefined);
    return Response.json(
      { result: "fail", msg: "暂时无法入库" },
      { status: 503 },
    );
  }
}
