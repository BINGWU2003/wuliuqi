import { type NextRequest } from "next/server";
import { fail, ok } from "@/lib/api-response";
import { isCollectionHandle, SHOP_CONFIG } from "@/lib/config";
import { listCollectionAccounts } from "@/lib/server/catalog";
import { parseCollectionFilterState } from "@/lib/shop-filters";

type Params = Promise<{ game: string }>;

export async function GET(
  request: NextRequest,
  segmentData: { params: Params },
) {
  try {
    const { game } = await segmentData.params;

    if (!isCollectionHandle(game)) {
      return fail("NOT_FOUND", "专区不存在", 404);
    }

    const searchParams = Object.fromEntries(request.nextUrl.searchParams);
    const filters = parseCollectionFilterState(searchParams, game);
    const page = Number(request.nextUrl.searchParams.get("page") ?? "1");
    const limit = Number(
      request.nextUrl.searchParams.get("limit") ??
        String(SHOP_CONFIG.defaultPageSize),
    );

    const result = await listCollectionAccounts({
      filters,
      handle: game,
      limit: Number.isFinite(limit) ? limit : SHOP_CONFIG.defaultPageSize,
      page: Number.isFinite(page) ? page : 1,
    });

    return ok(result);
  } catch (error) {
    console.error("获取专区账号列表失败:", error);
    return fail("INTERNAL_ERROR", "获取账号列表失败", 500);
  }
}
