import type {
  AdminAccountUpdateInput,
  AdminAccountSellInput,
} from "@wuliuqi/validators";
export type Merchant = NonNullable<AdminAccountUpdateInput["merchant"]>;
export function mirrorRequest<T>(payload: object) {
  return requestJson<T>("/api/xianyu", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
import { ApiError } from "./validation";
import { DEFAULT_GAME_KEY } from "@wuliuqi/types";
import type {
  AccountAttributes,
  AccountSort,
  AccountStatus,
  AccountWritableStatus,
  AdminAccount,
  AdminAccountListResult,
  AdminAccountStatistics,
  AdminEmail,
  AdminEmailListResult,
  AdminEmailPostfix,
  AdminUser,
  ApiResponse,
  Carousel,
  CarouselItem,
  EmailBindStatus,
  GameAttributeDefinition,
  GameAttributeOption,
  GameAttributeType,
  GameKey,
  ProductViewTab,
  UploadCredential,
  UploadResult,
  XianyuSyncState,
} from "@wuliuqi/types";
import { compressImageFile } from "@wuliuqi/utils/browser/image-compress";
import COS from "cos-js-sdk-v5";

export type CreateProductPayload = {
  templateId?: string;
  templateVersion?: number;
  requestId?: string;
  schedule?: string;
  remark?: string;
  shopId: string;
  gameKey?: GameKey;
  title: string;
  description: string;
  images: string[];
  price: number;
  publishNow?: boolean;
  showInShop?: boolean;
  attributes?: AccountAttributes;
  costPrice?: number;
  email?: string | null;
};

export type UpdateProductPayload = {
  version?: string;
  merchant?: Merchant;
  schedule?: string;
  remark?: string;
  gameKey?: GameKey;
  title?: string;
  description?: string;
  images?: string[];
  price?: number;
  status?: AccountWritableStatus;
  expectedRemoteUpdateTime?: number;
  showInShop?: boolean;
  ignored?: boolean;
  attributes?: AccountAttributes;
  costPrice?: number | null;
  soldPrice?: number | null;
  email?: string | null;
};

export type LocalShopItem = {
  subscribed: boolean;
  expires: number;
  subscribedUntil: number;
  services?: string;
  business?: string;
  deposit?: boolean;
  nick?: string;
  trial?: boolean;
  pro?: boolean;
  templates: {
    id: string;
    name: string;
    isDefault: boolean;
    profile: Record<string, unknown>;
    version: number;
    validity: string;
    checkedAt: string | null;
    issue: string | null;
    checkError: string | null;
    updatedAt: string;
  }[];
  id: string;
  username: string;
  name: string;
  valid: boolean;
  updatedAt: string;
  templateProductId: string | null;
  productCount: number;
};

export type PublishOptionsResponse = {
  autoShowInShop: boolean;
  writeEnabled: boolean;
  shops: Array<{
    id: string;
    name: string;
    username: string;
    valid: boolean;
    hasTemplate: boolean;
    templates: LocalShopItem["templates"];
    templateProductId: string | null;
  }>;
};

export type EmailPayload = {
  gameKey?: GameKey;
  prefix: string;
  postfix: string;
  bindStatus?: EmailBindStatus;
};

export type EmailPostfixPayload = {
  postfix?: string;
  enabled?: boolean;
  sortOrder?: number;
};

export type AttributeDefinitionPayload = {
  gameKey?: string;
  attrKey?: string;
  label?: string;
  type?: GameAttributeType;
  unit?: string;
  options?: GameAttributeOption[];
  enabled?: boolean;
  sortOrder?: number;
};

async function readApi<T>(response: Response): Promise<T> {
  const payload = (await response.json()) as ApiResponse<T>;

  if (!payload.success) {
    throw new ApiError(payload.error, response.status);
  }

  return payload.data;
}

export async function requestJson<T>(
  url: string,
  init: RequestInit & { body?: BodyInit | null } = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  return readApi<T>(await fetch(url, { ...init, headers }));
}

function paramsFrom(
  values: Record<string, string | number | boolean | undefined>,
) {
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== "") {
      params.set(key, String(value));
    }
  }

  return params;
}

export async function fetchMe() {
  return requestJson<AdminUser>("/api/auth/me");
}

export async function login(email: string, password: string) {
  return requestJson<{ user: AdminUser }>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export async function logout() {
  return requestJson<{ loggedOut: boolean }>("/api/auth/logout", {
    method: "POST",
  });
}

export async function fetchAccounts(values: {
  game_key?: GameKey;
  tab?: ProductViewTab;
  remote_status?: number;
  product_status?: number;
  publish_status?: number;
  review?: boolean;
  visible?: boolean;
  show_in_shop?: "true" | "false";
  sold?: "true" | "false";
  ignored?: "all" | "true" | "false";
  shop_id?: string;
  sync_state?: XianyuSyncState;
  page?: number;
  limit?: number;
  keyword?: string;
  status?: AccountStatus;
  sort?: AccountSort;
  updated_from?: string;
  updated_to?: string;
}) {
  const params = paramsFrom(values);
  return requestJson<AdminAccountListResult>(`/api/accounts?${params}`);
}

export async function fetchAccountStatistics(
  gameKey: GameKey = DEFAULT_GAME_KEY,
) {
  const params = paramsFrom({ game_key: gameKey });
  return requestJson<AdminAccountStatistics>(
    `/api/statistics/accounts?${params}`,
  );
}

export async function fetchAccount(
  id: number,
  gameKey: GameKey = DEFAULT_GAME_KEY,
) {
  const params = paramsFrom({ game_key: gameKey });
  return requestJson<AdminAccount>(`/api/accounts/${id}?${params}`);
}

export async function createAccount(payload: CreateProductPayload) {
  return requestJson<AdminAccount>("/api/accounts", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateAccount(id: number, payload: UpdateProductPayload) {
  const params = paramsFrom({ game_key: payload.gameKey });

  return requestJson<AdminAccount>(`/api/accounts/${id}?${params}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function sellAccount(
  id: number,
  soldPrice: number,
  extra?: Omit<AdminAccountSellInput, "soldPrice">,
) {
  return requestJson<AdminAccount>(`/api/accounts/${id}/sell`, {
    method: "POST",
    body: JSON.stringify({ soldPrice, ...extra }),
  });
}

export async function deleteAccount(id: number) {
  return requestJson<{ deleted: boolean; remoteDeleted: boolean }>(
    `/api/accounts/${id}`,
    { method: "DELETE" },
  );
}

export async function verifyProduct(accountId: number) {
  return requestJson<AdminAccount>("/api/xianyu", {
    method: "POST",
    body: JSON.stringify({ action: "verify", accountId }),
  });
}

export async function suggestProductAttributes(
  title: string,
  description: string,
  useAi = true,
) {
  return requestJson<{
    rules: AccountAttributes;
    ai: AccountAttributes;
    merged: AccountAttributes;
  }>("/api/xianyu", {
    method: "POST",
    body: JSON.stringify({ action: "suggest", title, description, useAi }),
  });
}

export type BatchEnrichScope = "pending_shop" | "missing_attrs" | "all_listed";

export type BatchEnrichTarget = {
  id: number;
  productId: string;
  title: string;
  price: number;
  showInShop: boolean;
  serialNumber: string | null;
  attributeCount: number;
};

export type ProductEnrichResult = {
  id: number;
  productId: string;
  title: string;
  showInShop: boolean;
  turnedOnShop: boolean;
  serialNumber: string | null;
  extractedCount: number;
  extractedLabels: string[];
  totalAttributeCount: number;
  status: "updated" | "skipped";
  skippedReason?: string;
};

export type BulkLocalOperation =
  | "show_in_shop"
  | "hide_from_shop"
  | "ignore"
  | "unignore";

export async function fetchBatchEnrichTargets(scope: BatchEnrichScope) {
  const params = paramsFrom({ scope });
  return requestJson<{ total: number; items: BatchEnrichTarget[] }>(
    `/api/accounts/batch-enrich?${params}`,
  );
}

export async function enrichSingleProduct(payload: {
  accountId: number;
  useAi: boolean;
  autoShowInShop: boolean;
  requireAttributes: boolean;
  overwriteAttributes: boolean;
}) {
  return requestJson<ProductEnrichResult>("/api/accounts/batch-enrich", {
    method: "POST",
    body: JSON.stringify({ action: "enrichOne", ...payload }),
  });
}

export async function bulkUpdateAccounts(
  accountIds: number[],
  operation: BulkLocalOperation,
) {
  return requestJson<{ updatedCount: number; skippedCount: number }>(
    "/api/accounts/batch-enrich",
    {
      method: "POST",
      body: JSON.stringify({ action: "bulkUpdate", accountIds, operation }),
    },
  );
}

export async function fetchPublishOptions() {
  return requestJson<PublishOptionsResponse>("/api/xianyu?view=options");
}

export async function fetchLocalShops() {
  return requestJson<{ shops: LocalShopItem[] }>("/api/xianyu?view=shops");
}

export async function refreshShops() {
  return requestJson<{ shops: LocalShopItem[] }>("/api/xianyu", {
    method: "POST",
    body: JSON.stringify({ action: "syncShops" }),
  });
}

export async function triggerManualSync(manual: "incremental" | "full") {
  return requestJson<unknown>("/api/xianyu/sync", {
    method: "POST",
    body: JSON.stringify({ action: "scan", manual }),
  });
}

export async function fetchAttributeDefinitions(gameKey = DEFAULT_GAME_KEY) {
  const params = paramsFrom({ game_key: gameKey });
  return requestJson<GameAttributeDefinition[]>(
    `/api/attribute-definitions?${params}`,
  );
}

export async function createAttributeDefinition(
  payload: AttributeDefinitionPayload,
) {
  return requestJson<GameAttributeDefinition>("/api/attribute-definitions", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateAttributeDefinition(
  id: number,
  payload: AttributeDefinitionPayload,
) {
  return requestJson<GameAttributeDefinition>(
    `/api/attribute-definitions/${id}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
}

export async function deleteAttributeDefinition(id: number) {
  return requestJson<GameAttributeDefinition>(
    `/api/attribute-definitions/${id}`,
    {
      method: "DELETE",
    },
  );
}

export async function clearAttributeDefinitionValues(id: number) {
  return requestJson<{ clearedCount: number }>(
    `/api/attribute-definitions/${id}/clear-values`,
    {
      method: "POST",
    },
  );
}

export async function fetchEmails(values: {
  game_key?: GameKey;
  page?: number;
  limit?: number;
  keyword?: string;
  bind_status?: EmailBindStatus;
}) {
  const params = paramsFrom(values);
  return requestJson<AdminEmailListResult>(`/api/emails?${params}`);
}

export async function fetchEmail(
  id: number,
  gameKey: GameKey = DEFAULT_GAME_KEY,
) {
  const params = paramsFrom({ game_key: gameKey });
  return requestJson<AdminEmail>(`/api/emails/${id}?${params}`);
}

export async function createEmail(payload: EmailPayload) {
  return requestJson<AdminEmail>("/api/emails", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateEmail(id: number, payload: EmailPayload) {
  const params = paramsFrom({ game_key: payload.gameKey });

  return requestJson<AdminEmail>(`/api/emails/${id}?${params}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deleteEmail(
  id: number,
  gameKey: GameKey = DEFAULT_GAME_KEY,
) {
  const params = paramsFrom({ game_key: gameKey });

  return requestJson<{ deleted: boolean }>(`/api/emails/${id}?${params}`, {
    method: "DELETE",
  });
}

export async function fetchEmailPostfixes() {
  return requestJson<AdminEmailPostfix[]>("/api/email-postfixes");
}

export async function createEmailPostfix(payload: EmailPostfixPayload) {
  return requestJson<AdminEmailPostfix>("/api/email-postfixes", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateEmailPostfix(
  id: number,
  payload: EmailPostfixPayload,
) {
  return requestJson<AdminEmailPostfix>(`/api/email-postfixes/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deleteEmailPostfix(id: number) {
  return requestJson<{ deleted: boolean }>(`/api/email-postfixes/${id}`, {
    method: "DELETE",
  });
}

export async function fetchCarousel(name: string) {
  return requestJson<Carousel>(`/api/carousels/${name}`);
}

export async function updateCarousel(name: string, items: CarouselItem[]) {
  return requestJson<Carousel>(`/api/carousels/${name}`, {
    method: "PATCH",
    body: JSON.stringify({ items }),
  });
}

async function uploadImage(file: File, folder: string) {
  const uploadFile = await compressImageFile(file);
  const credential = await createUploadCredential(uploadFile, folder);
  const cos = new COS({
    SecretId: credential.credentials.tmpSecretId,
    SecretKey: credential.credentials.tmpSecretKey,
    SecurityToken: credential.credentials.sessionToken,
    StartTime: credential.startTime,
    ExpiredTime: credential.expiredTime,
  });

  await cos.putObject({
    Body: uploadFile,
    Bucket: credential.bucket,
    ContentType: uploadFile.type,
    Key: credential.key,
    Region: credential.region,
  });

  return {
    key: credential.key,
    url: credential.url,
    size: uploadFile.size,
    contentType: uploadFile.type,
  } satisfies UploadResult;
}

export async function uploadImages(
  files: File[],
  folder: string,
  parallelLimit = 3,
) {
  const results: UploadResult[] = [];
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < files.length) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      const file = files[currentIndex];

      if (!file) {
        continue;
      }

      results[currentIndex] = await uploadImage(file, folder);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(parallelLimit, files.length) }, () =>
      worker(),
    ),
  );

  return results;
}

function createUploadCredential(file: File, folder: string) {
  return requestJson<UploadCredential>("/api/uploads/credentials", {
    method: "POST",
    body: JSON.stringify({
      contentType: file.type,
      fileName: file.name,
      folder,
      size: file.size,
    }),
  });
}
