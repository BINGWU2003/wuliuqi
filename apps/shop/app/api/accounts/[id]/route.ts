import { getShopAccountById } from "@wuliuqi/domain";
import { type NextRequest } from "next/server";
import { isGameKey } from "@/lib/config";
import { fail, ok } from "@/lib/api-response";

type Params = Promise<{ id: string }>;

export async function GET(
  request: NextRequest,
  segmentData: { params: Params },
) {
  try {
    const { id: rawId } = await segmentData.params;
    const id = Number(rawId);

    if (!Number.isSafeInteger(id) || id < 1) {
      return fail("BAD_REQUEST", "无效的账号ID", 400);
    }

    const keys = request.nextUrl.searchParams.getAll("game_key");
    if (keys.some((key) => !isGameKey(key))) {
      return fail("NOT_FOUND", "账号未找到", 404);
    }
    const account = await getShopAccountById(id, keys[0]);

    if (!account) {
      return fail("NOT_FOUND", "账号未找到", 404);
    }

    return ok(account);
  } catch (error) {
    console.error("获取账号详情失败:", error);
    return fail("INTERNAL_ERROR", "获取账号详情失败", 500);
  }
}
