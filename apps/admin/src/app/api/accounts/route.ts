import { createXianyuProduct, listAdminAccounts } from "@wuliuqi/domain";
import {
  adminAccountCreateSchema,
  adminAccountListQuerySchema,
} from "@wuliuqi/validators";
import { type NextRequest } from "next/server";
import { fail, handleError, ok } from "@/lib/api-response";
import { requireAdminSession } from "@/lib/session";

export const maxDuration = 60;

export async function GET(request: NextRequest) {
  try {
    await requireAdminSession();
    const query = adminAccountListQuerySchema.parse(
      Object.fromEntries(request.nextUrl.searchParams),
    );
    const result = await listAdminAccounts(query, true);

    return ok(result);
  } catch (error) {
    return handleError(error, "获取商品列表失败");
  }
}

export async function POST(request: NextRequest) {
  try {
    const { id: actor } = await requireAdminSession();
    const input = adminAccountCreateSchema.parse(await request.json());
    if (input.schedule)
      return fail("BAD_REQUEST", "不再支持定时上架，请刷新页面后重试", 400);
    const product = await createXianyuProduct(input, actor);

    return ok(product, { status: 201 });
  } catch (error) {
    return handleError(error, "创建闲鱼商品失败");
  }
}
