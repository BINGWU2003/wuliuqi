import { type NextRequest } from "next/server";
import { fail, ok } from "@/lib/api-response";
import { SHOP_CONFIG } from "@/lib/config";
import { listCollectionAccounts } from "@/lib/server/catalog";
import { parseCollectionFilterState } from "@/lib/shop-filters";

export async function GET(request: NextRequest) {
  try {
    const searchParams = Object.fromEntries(request.nextUrl.searchParams);
    const filters = parseCollectionFilterState(searchParams, "all");
    const page = Number(request.nextUrl.searchParams.get("page") ?? "1");
    const limit = Number(
      request.nextUrl.searchParams.get("limit") ??
        String(SHOP_CONFIG.defaultPageSize),
    );

    if (!filters.keyword) {
      return ok({
        keyword: "",
        list: [],
        pagination: {
          limit: Number.isFinite(limit) ? limit : SHOP_CONFIG.defaultPageSize,
          page: 1,
          total: 0,
          totalPages: 0,
        },
      });
    }

    const result = await listCollectionAccounts({
      filters,
      handle: "all",
      limit: Number.isFinite(limit) ? limit : SHOP_CONFIG.defaultPageSize,
      page: Number.isFinite(page) ? page : 1,
    });

    return ok({
      keyword: filters.keyword,
      ...result,
    });
  } catch (error) {
    console.error("搜索账号失败:", error);
    return fail("INTERNAL_ERROR", "搜索账号失败", 500);
  }
}
