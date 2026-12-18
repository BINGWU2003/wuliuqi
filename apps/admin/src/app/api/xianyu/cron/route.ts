import { timingSafeEqual, createHash } from "node:crypto";
import { runSync } from "@wuliuqi/domain";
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
  return Response.json({ processed: await runSync() });
}
