import {
  deleteXianyuProduct,
  getAdminAccountById,
  updateXianyuProduct,
} from "@wuliuqi/domain";
import { adminAccountUpdateSchema } from "@wuliuqi/validators";
import { type NextRequest } from "next/server";
import { fail, handleError, ok, parseId } from "@/lib/api-response";
import { requireAdminSession } from "@/lib/session";

export const maxDuration = 60;

type Params = Promise<{ id: string }>;

export async function GET(
  request: NextRequest,
  segmentData: { params: Params },
) {
  try {
    await requireAdminSession();
    const { id: rawId } = await segmentData.params;
    const id = parseId(rawId);

    if (!id) {
      return fail("BAD_REQUEST", "无效的商品ID", 400);
    }

    const product = await getAdminAccountById(
      id,
      request.nextUrl.searchParams.get("game_key") ?? undefined,
    );

    if (!product) {
      return fail("NOT_FOUND", "商品未找到", 404);
    }

    return ok(product);
  } catch (error) {
    return handleError(error, "获取商品详情失败");
  }
}

export async function PATCH(
  request: NextRequest,
  segmentData: { params: Params },
) {
  try {
    const { id: actor } = await requireAdminSession();
    const { id: rawId } = await segmentData.params;
    const id = parseId(rawId);

    if (!id) {
      return fail("BAD_REQUEST", "无效的商品ID", 400);
    }

    const input = adminAccountUpdateSchema.parse(await request.json());
    if (input.schedule)
      return fail("BAD_REQUEST", "不再支持定时上架，请刷新页面后重试", 400);
    const product = await updateXianyuProduct(id, input, actor);

    return ok(product);
  } catch (error) {
    return handleError(error, "更新商品失败");
  }
}

export async function DELETE(
  _request: NextRequest,
  segmentData: { params: Params },
) {
  try {
    const { id: actor } = await requireAdminSession();
    const { id: rawId } = await segmentData.params;
    const id = parseId(rawId);

    if (!id) {
      return fail("BAD_REQUEST", "无效的商品ID", 400);
    }

    const result = await deleteXianyuProduct(id, actor);
    return ok(result);
  } catch (error) {
    return handleError(error, "删除商品失败");
  }
}
