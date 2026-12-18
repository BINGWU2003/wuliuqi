import { adminWrite } from "@wuliuqi/domain";
import { finishAdminWrite } from "@/lib/xianyu";
import { sellAdminAccount } from "@wuliuqi/domain";
import { adminAccountSellSchema } from "@wuliuqi/validators";
import { type NextRequest } from "next/server";
import { fail, handleError, ok, parseId } from "@/lib/api-response";
import { requireAdminSession } from "@/lib/session";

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
      return fail("BAD_REQUEST", "无效的账号ID", 400);
    }

    const input = adminAccountSellSchema.parse(await request.json());
    const account = await adminWrite(actor, "确认售出", id, (tx) =>
      sellAdminAccount(
        id,
        input,
        request.nextUrl.searchParams.get("game_key") ?? undefined,
        tx,
      ),
    );

    return ok(await finishAdminWrite(account));
  } catch (error) {
    return handleError(error, "出售账号失败");
  }
}
