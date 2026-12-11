import type { ApiResponse, PublicShopAccount } from "@wuliuqi/types";
import type { CollectionHandle } from "@/lib/config";
import type { CatalogPageResult } from "@/lib/server/catalog";

async function readApi<T>(response: Response): Promise<T> {
  let payload: ApiResponse<T>;

  try {
    payload = (await response.json()) as ApiResponse<T>;
  } catch {
    throw new Error(
      response.ok ? "接口响应格式异常" : `请求失败 (${response.status})`,
    );
  }

  if (!payload.success) {
    throw new Error(payload.error.message || "请求失败");
  }

  return payload.data;
}

export async function fetchCollectionPage(
  handle: CollectionHandle,
  params: URLSearchParams,
  init?: RequestInit,
): Promise<CatalogPageResult> {
  const query = params.toString();
  const url = query
    ? `/api/collections/${handle}?${query}`
    : `/api/collections/${handle}`;

  return readApi<CatalogPageResult>(await fetch(url, init));
}

export interface SearchApiResult extends CatalogPageResult {
  keyword: string;
}

export async function fetchSearchResults(
  params: URLSearchParams,
  init?: RequestInit,
): Promise<SearchApiResult> {
  const query = params.toString();
  const url = query ? `/api/search?${query}` : "/api/search";

  return readApi<SearchApiResult>(await fetch(url, init));
}

export async function fetchPredictiveSearch(
  keyword: string,
  limit = 5,
  init?: RequestInit,
): Promise<PublicShopAccount[]> {
  const params = new URLSearchParams({
    limit: String(limit),
    page: "1",
    q: keyword.trim(),
  });
  const result = await fetchSearchResults(params, init);

  return result.list;
}
