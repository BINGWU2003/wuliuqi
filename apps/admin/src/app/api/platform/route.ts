import { after, type NextRequest } from "next/server";
import { z } from "zod";
import { permissionList, authorizeInput } from "@wuliuqi/validators";
import { hashPassword } from "@wuliuqi/auth";
import {
  resumeLogin,
  editPermissions,
  platformOverview,
  authorizeBrowser,
  reviewDevice,
  revokeDevice,
  decideChanges,
  processPublication,
  manageMember,
  audit,
  DomainError,
} from "@wuliuqi/domain";
import { requireAdminSession } from "@/lib/session";
import { platformOrigin } from "@/lib/platform-origin";
import { ok, fail } from "@/lib/api-response";
export const maxDuration = 120;
const consent = { allow: z.boolean(), permissions: permissionList };
const input = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("authorize"),
    request: authorizeInput,
    ...consent,
  }),
  z.strictObject({
    action: z.literal("permissions"),
    id: z.uuid(),
    permissions: permissionList,
  }),
  z.strictObject({
    action: z.literal("resume"),
    id: z.uuid(),
    request: authorizeInput,
    permissions: permissionList.optional(),
  }),
  z.strictObject({ action: z.literal("lookup"), code: z.string().max(20) }),
  z.strictObject({
    action: z.literal("device"),
    code: z.string().max(20),
    ...consent,
  }),
  z.strictObject({ action: z.literal("revoke"), id: z.uuid() }),
  z.strictObject({
    action: z.literal("decide"),
    id: z.uuid(),
    allow: z.boolean(),
  }),
  z.strictObject({
    action: z.literal("add"),
    name: z.string().trim().min(1).max(100),
    email: z.email().max(100),
    password: z
      .string()
      .min(12)
      .refine((p) => Buffer.byteLength(p) <= 72),
  }),
  z.strictObject({ action: z.literal("remove"), id: z.int().positive() }),
]);
function error(e: unknown) {
  if (e instanceof DomainError) return fail(e.code, e.message, e.status);
  if (e instanceof z.ZodError || e instanceof SyntaxError)
    return fail("BAD_REQUEST", "请核对请求参数", 400);
  const code = (e as { code?: string })?.code;
  if (code === "UNAUTHORIZED") return fail(code, "请重新登录", 401);
  if (code === "P2002") return fail("CONFLICT", "该邮箱已被使用", 409);
  if (code === "P2034") return fail("STALE", "商品或设备已变化，请刷新", 409);
  return fail("ERROR", "操作失败，请刷新核对", 500);
}
export async function GET() {
  try {
    return ok(await platformOverview((await requireAdminSession()).id), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (e) {
    return error(e);
  }
}
export async function POST(r: NextRequest) {
  try {
    const actor = (await requireAdminSession()).id;
    if (
      r.headers.get("origin") !== platformOrigin(r) ||
      !r.headers.get("content-type")?.startsWith("application/json")
    )
      return fail("FORBIDDEN", "请在后台确认", 403);
    const d = input.parse(await r.json());
    switch (d.action) {
      case "authorize":
        return ok(
          {
            redirect: await authorizeBrowser(
              actor,
              d.request,
              d.allow,
              d.permissions,
            ),
          },
          { headers: { "Cache-Control": "no-store" } },
        );
      case "permissions":
        await editPermissions(actor, d.id, d.permissions);
        break;
      case "resume":
        return ok(
          {
            redirect: await resumeLogin(actor, d.request, d.id, d.permissions),
          },
          { headers: { "Cache-Control": "no-store" } },
        );
      case "lookup":
        return ok(await reviewDevice(actor, d.code));
      case "device":
        await reviewDevice(actor, d.code, d.allow, d.permissions);
        break;
      case "revoke":
        await revokeDevice(actor, d.id);
        break;
      case "decide": {
        const ids = await decideChanges(actor, d.id, d.allow).catch(
          async (e) => {
            await audit({ actor }, "网页确认", "失败", undefined, undefined, {
              id: d.id,
            });
            throw e;
          },
        );
        after(async () => {
          for (const id of ids)
            await processPublication(id).catch(() => undefined);
        });
        break;
      }
      case "add":
        await manageMember(actor, {
          name: d.name,
          email: d.email,
          password: await hashPassword(d.password),
        });
        break;
      case "remove":
        await manageMember(actor, { id: d.id });
    }
    return ok({ success: true });
  } catch (e) {
    return error(e);
  }
}
