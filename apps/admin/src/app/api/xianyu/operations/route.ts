import { z } from "zod";
import { type NextRequest } from "next/server";
import { productHistory, restoreFields, unreadAlerts } from "@wuliuqi/domain";
import { fail, handleError, ok } from "@/lib/api-response";
import { platformOrigin } from "@/lib/platform-origin";
import { requireAdminSession } from "@/lib/session";

export const maxDuration = 120;

const command = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("restore"),
    accountId: z.int().positive(),
    version: z.iso.datetime(),
    eventId: z.uuid(),
  }),
]);

export async function GET(request: NextRequest) {
  try {
    await requireAdminSession();
    const q = request.nextUrl.searchParams;
    if (q.has("alerts")) return ok({ count: await unreadAlerts() });
    return ok(
      await productHistory(
        z.coerce.number().int().positive().parse(q.get("accountId")),
        z.coerce
          .number()
          .int()
          .positive()
          .max(10000)
          .parse(q.get("page") ?? 1),
      ),
    );
  } catch (e) {
    return handleError(e, "读取记录失败");
  }
}

export async function POST(request: NextRequest) {
  try {
    const actor = (await requireAdminSession()).id;
    if (
      request.headers.get("origin") !== platformOrigin(request) ||
      !request.headers.get("content-type")?.startsWith("application/json")
    )
      return fail("FORBIDDEN", "请在后台操作", 403);
    const d = command.parse(await request.json());
    if (d.action === "restore") {
      await restoreFields(actor, d.accountId, d.eventId, d.version);
      return ok({ message: "已恢复公开字段并同步至闲鱼" });
    }
    return fail("BAD_REQUEST", "未知操作", 400);
  } catch (e) {
    if (
      ["P2034", "P2002", "P2025"].includes((e as { code?: string }).code ?? "")
    )
      return fail("CONFLICT", "记录已变化，请刷新核对", 409);
    return handleError(e, "操作失败，请刷新核对");
  }
}
