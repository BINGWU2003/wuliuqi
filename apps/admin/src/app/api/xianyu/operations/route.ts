import { z } from "zod";
import { after, type NextRequest } from "next/server";
import {
  productHistory,
  restoreFields,
  mappingReview,
  changeMapping,
  processPublication,
  runSync,
  unreadAlerts,
} from "@wuliuqi/domain";
import { requireAdminSession } from "@/lib/session";
import { platformOrigin } from "@/lib/platform-origin";
import { ok, fail, handleError } from "@/lib/api-response";
export const maxDuration = 120;
const productId = z.string().regex(/^[1-9]\d{0,18}$/);
const base = { productId, version: z.string().regex(/^[a-f0-9]{64}$/) };
const command = z.discriminatedUnion("action", [
  z.strictObject({
    ...base,
    action: z.literal("bind"),
    accountId: z.int().positive(),
    accountVersion: z.iso.datetime(),
  }),
  z.strictObject({ ...base, action: z.literal("unbind") }),
  z.strictObject({
    ...base,
    action: z.literal("align"),
    source: z.union([productId, z.literal("local")]),
  }),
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
    if (q.has("productId"))
      return ok(
        await mappingReview(
          productId.parse(q.get("productId")),
          z
            .string()
            .trim()
            .max(100)
            .parse(q.get("q") ?? ""),
        ),
      );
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
      after(async () => {
        await processPublication(d.accountId);
      });
      return ok({ message: "已恢复公开字段，请核对发布记录" });
    }
    const result = await changeMapping(actor, d);
    if (result.publish)
      after(async () => {
        await processPublication(result.publish!);
      });
    else if (d.action === "bind")
      after(async () => {
        await runSync({ mapping: d.productId });
      });
    return ok(result);
  } catch (e) {
    if (
      ["P2034", "P2002", "P2025"].includes((e as { code?: string }).code ?? "")
    )
      return fail("CONFLICT", "记录已变化，请刷新核对", 409);
    return handleError(e, "操作失败，请刷新核对");
  }
}
