import { adminWrite } from "@wuliuqi/domain";
import { recycleBin, restoreAdminAccount } from "@wuliuqi/domain";
import { z } from "zod";
import type { NextRequest } from "next/server";
import { requireAdminSession } from "@/lib/session";
import { ok, fail, handleError } from "@/lib/api-response";

export async function GET(request: NextRequest) {
  try {
    await requireAdminSession();
    const page = z.coerce
      .number()
      .int()
      .min(1)
      .max(100000)
      .parse(request.nextUrl.searchParams.get("page") ?? 1);
    return ok(await recycleBin(page));
  } catch (e) {
    return handleError(e, "读取回收站失败");
  }
}
export async function POST(request: NextRequest) {
  try {
    const { id: actor } = await requireAdminSession();
    if (
      !request.headers.get("content-type")?.startsWith("application/json") ||
      (request.headers.has("origin") &&
        request.headers.get("origin") !== request.nextUrl.origin)
    )
      return fail("FORBIDDEN", "请从后台恢复账号", 403);
    const { id, deletedAt } = z
      .object({ id: z.int().positive(), deletedAt: z.iso.datetime() })
      .parse(await request.json());
    return ok(
      await adminWrite(actor, "回收站恢复", id, (tx) =>
        restoreAdminAccount(id, deletedAt, tx),
      ),
    );
  } catch (e) {
    return handleError(e, "恢复账号失败");
  }
}
