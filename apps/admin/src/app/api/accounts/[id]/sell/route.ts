import { sellXianyuProduct } from "@wuliuqi/domain";
import { adminAccountSellSchema } from "@wuliuqi/validators";
import { type NextRequest } from "next/server";
import { fail, handleError, ok, parseId } from "@/lib/api-response";
import { requireAdminSession } from "@/lib/session";

export const maxDuration = 60;

type Params = Promise<{ id: string }>;

export async function POST(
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

    const input = adminAccountSellSchema.parse(await request.json());
    const product = await sellXianyuProduct(id, input, actor);

    return ok(product);
  } catch (error) {
    return handleError(error, "确认售出失败");
  }
}
