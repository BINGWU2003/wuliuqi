import type { z } from "zod";
import type {
  Authorization,
  TokenRequest,
  ProductChange,
  productCreate,
  editInput,
  imageInput,
} from "@wuliuqi/validators";
import type {
  UploadCredential,
  Pagination,
  AccountAttributes,
} from "@wuliuqi/types";
export type Product = {
  id: number;
  version: string;
  productId: string;
  itemId: string | null;
  shopId: string;
  shopName: string;
  serialNumber: string | null;
  title: string;
  description: string;
  images: string[];
  price: number;
  status: 1 | 2 | 3;
  productStatus: number;
  publishStatus: number | null;
  visibleInShop: boolean;
  confirmed: boolean;
  remoteStatus: number;
  syncState: string;
  showInShop: boolean;
  ignored: boolean;
  attributes: AccountAttributes;
  xianyuUrl: string;
  email?: string;
  costPrice?: number;
};
export type Approval = {
  id: string;
  state:
    | "pending"
    | "processing"
    | "partial"
    | "failed"
    | "applied"
    | "rejected"
    | "expired"
    | "revoked";
  expiresAt: string;
};
type WriteProduct = Product | Pick<Product, "id" | "version">;
type Review = {
  approval: Approval & {
    url: string;
    changes: (ProductChange & { before?: unknown })[];
  };
};
export type Tokens = {
  access_token: string;
  refresh_token: string;
  token_type: "Bearer";
  expires_in: number;
  private_read: boolean;
};
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
export function createClient(
  origin: string,
  token?: string,
  send: typeof fetch = fetch,
) {
  const base = new URL(origin);
  if (
    base.username ||
    base.password ||
    !(
      base.protocol === "https:" ||
      (base.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname))
    )
  )
    throw Error("仅允许 HTTPS 或本机服务");
  const client_id = "wuliuqi-cli";
  async function request<T>(
    path: string,
    method = "GET",
    body?: unknown,
    anonymous = false,
  ): Promise<T> {
    if (!anonymous && !token)
      throw new ApiError(401, "invalid_token", "请先登录");
    const response = await send(base.origin + "/api/v1/" + path, {
      method,
      headers: {
        ...(anonymous ? {} : { Authorization: "Bearer " + token }),
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(125000),
    });
    const data = await response.json();
    if (!response.ok)
      throw new ApiError(
        response.status,
        data.error,
        data.message ?? data.error_description ?? data.error,
      );
    return data;
  }
  return {
    authorizeUrl: (
      input: Omit<
        Authorization,
        "client_id" | "response_type" | "code_challenge_method"
      >,
    ) =>
      base.origin +
      "/cli/authorize?" +
      new URLSearchParams({
        ...input,
        client_id,
        response_type: "code",
        code_challenge_method: "S256",
      }),
    prepare: (input: Authorization) =>
      request<{ prepared: boolean }>("oauth/prepare", "POST", input),
    device: (device_name: string) =>
      request<{
        device_code: string;
        user_code: string;
        verification_uri: string;
        interval: number;
        expires_in: number;
      }>("oauth/device", "POST", { client_id, device_name }, true),
    exchange: (input: TokenRequest) =>
      request<Tokens>("oauth/token", "POST", input, true),
    revoke: () => request<{ revoked: true }>("oauth/revoke", "POST"),
    me: () =>
      request<{
        deviceId: string;
        actor: number;
        privateRead: boolean;
        permissions: string[];
      }>("me"),
    products: (query: Record<string, string | number> = {}) =>
      request<{ list: Product[]; pagination: Pagination }>(
        "products?" +
          new URLSearchParams(
            Object.entries(query).map(([k, v]) => [k, String(v)]),
          ),
      ),
    product: (id: number) => request<Product>("products/" + id),
    templates: (shopId: string) =>
      request<
        { id: string; name: string; version: number; isDefault: boolean }[]
      >("templates?shopId=" + encodeURIComponent(shopId)),
    publications: (requestId?: string) =>
      request<
        {
          id: string;
          stage: string;
          requestId: string;
          shopId: string;
          productId?: string | null;
          message?: string;
          updatedAt: string;
        }[]
      >(
        "publications" +
          (requestId ? "?requestId=" + encodeURIComponent(requestId) : ""),
      ),
    resume: (
      id: string,
      patch: {
        email?: string | null;
        productId?: string;
        verifyOnly?: boolean;
      } = {},
    ) =>
      request<{ product: WriteProduct }>(
        "publications/" + encodeURIComponent(id) + "/resume",
        "POST",
        patch,
      ),
    create: async (data: z.input<typeof productCreate>) => {
      const requestId = data.requestId ?? crypto.randomUUID();
      try {
        return await request<{ product: WriteProduct; requestId?: string }>(
          "products",
          "POST",
          { ...data, requestId },
        );
      } catch (e) {
        if (e instanceof Error) e.message += "（请求号 " + requestId + "）";
        throw e;
      }
    },
    edit: (id: number, data: z.input<typeof editInput>) =>
      request<{ product: WriteProduct } | Review>(
        "products/" + id,
        "PATCH",
        data,
      ),
    remove: (id: number, version: string) =>
      request<Review>("products/" + id, "DELETE", { version }),
    batch: (changes: ProductChange[]) =>
      request<Review>("products/batch", "POST", { changes }),
    approval: (id: string) =>
      request<Approval>("approvals/" + encodeURIComponent(id)),
    shops: () =>
      request<
        {
          authorize_id: string;
          user_name: string;
          shop_name?: string | null;
          is_valid: boolean;
        }[]
      >("shops"),
    image: (input: z.input<typeof imageInput>) =>
      request<UploadCredential>("images", "POST", input),
    sync: () =>
      request<{
        enabled: boolean;
        writeEnabled?: boolean;
        queued: number;
        verifyingCount?: number;
        fullDay: string;
        cursor: number;
        errors: { productId: string | null; message: string | null }[];
      }>("sync"),
    scan: (manual: "incremental" | "full") =>
      request<{ processed: number }>("sync", "POST", { manual }),
  };
}
