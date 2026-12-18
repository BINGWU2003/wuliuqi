import { adminWrite } from "@wuliuqi/domain";
import { finishAdminWrite } from "@/lib/xianyu";
import { updateAdminAccountStatus } from "@wuliuqi/domain";
import { accountStatusSchema } from "@wuliuqi/validators";
import { type NextRequest } from "next/server";
import { fail, handleError, ok, parseId } from "@/lib/api-response";
import { requireAdminSession } from "@/lib/session";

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
      return fail("BAD_REQUEST", "无效的账号ID", 400);
    }

    const { status } = accountStatusSchema.parse(await request.json());
    const account = await adminWrite(actor, "修改上下架状态", id, (tx) =>
      updateAdminAccountStatus(
        id,
        status,
        request.nextUrl.searchParams.get("game_key") ?? undefined,
        tx,
      ),
    );

    return ok(await finishAdminWrite(account));
  } catch (error) {
    return handleError(error, "更新账号状态失败");
  }
}
