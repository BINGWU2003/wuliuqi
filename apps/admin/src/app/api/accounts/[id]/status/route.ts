import { updateXianyuProductStatus } from "@wuliuqi/domain";
import { accountStatusSchema } from "@wuliuqi/validators";
import { type NextRequest } from "next/server";
import { fail, handleError, ok, parseId } from "@/lib/api-response";
import { requireAdminSession } from "@/lib/session";

export const maxDuration = 60;

type Params = Promise<{ id: string }>;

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

    const { status, expectedRemoteUpdateTime } = accountStatusSchema.parse(
      await request.json(),
    );
    const product = await updateXianyuProductStatus(
      id,
      status,
      expectedRemoteUpdateTime,
      actor,
    );

    return ok(product);
  } catch (error) {
    return handleError(error, "更新闲鱼上下架状态失败");
  }
}
