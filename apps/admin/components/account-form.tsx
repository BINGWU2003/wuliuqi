"use client";

import {
  ACCOUNT_STATUS,
  ACCOUNT_STATUS_LABELS,
  DEFAULT_GAME_KEY,
  EMAIL_BIND_STATUS,
} from "@wuliuqi/types";
import type {
  AccountAttributePrimitive,
  AccountAttributes,
  AccountStatus,
  AccountWritableStatus,
  AdminEmail,
  GameAttributeDefinition,
} from "@wuliuqi/types";
import type { publicationOptions } from "@wuliuqi/domain";
import { Badge } from "@wuliuqi/ui/components/badge";
import { Button } from "@wuliuqi/ui/components/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@wuliuqi/ui/components/card";
import { Input } from "@wuliuqi/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@wuliuqi/ui/components/select";
import { Skeleton } from "@wuliuqi/ui/components/skeleton";
import { Spinner } from "@wuliuqi/ui/components/spinner";
import { toast } from "@wuliuqi/ui/components/sonner";
import { ArrowLeft, Save, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ImageUploader } from "@/components/image-uploader";
import { RichTextEditor } from "@/components/rich-text-editor";
import { EmailBindStatusBadge } from "@/components/status-badge";
import {
  createAccount,
  requestJson,
  fetchAccount,
  fetchAttributeDefinitions,
  fetchEmails,
  updateAccount,
} from "@/lib/client-api";
import { ADMIN_ACCOUNTS_CHANGED_EVENT } from "@/lib/events";
import { errorMessage } from "@/lib/feedback";
import { formatDate, formatPrice } from "@/lib/format";

type AccountFormState = {
  serialNumber: string;
  images: string[];
  attributes: AccountAttributes;
  price: number;
  costPrice: number;
  soldPrice: number;
  soldAt: string;
  title: string;
  description: string;
  xianyuUrl: string;
  email: string;
  status: AccountStatus;
};

const emptyForm: AccountFormState = {
  serialNumber: "",
  images: [],
  attributes: {},
  price: 0,
  costPrice: 0,
  soldPrice: 0,
  soldAt: "",
  title: "",
  description: "",
  xianyuUrl: "",
  email: "",
  status: ACCOUNT_STATUS.listed,
};

type AccountFormPresentation = "page" | "modal";
type AccountFormMode = "edit" | "view";
const EMPTY_SELECT_VALUE = "__empty";

export function AccountForm({
  accountId,
  mode = "edit",
  onBusyChange,
  presentation = "page",
}: {
  accountId?: number;
  mode?: AccountFormMode;
  onBusyChange?: (busy: boolean) => void;
  presentation?: AccountFormPresentation;
}) {
  const router = useRouter();
  const isModal = presentation === "modal";
  const gameKey = DEFAULT_GAME_KEY;
  const [form, setForm] = useState<AccountFormState>(emptyForm);
  const [options, setOptions] =
    useState<Awaited<ReturnType<typeof publicationOptions>>>();
  const [shopError, setShopError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    requestJson<Awaited<ReturnType<typeof publicationOptions>>>(
      "/api/xianyu?view=options" + (accountId ? "&accountId=" + accountId : ""),
      { signal: controller.signal },
    )
      .then((value) => {
        if (!controller.signal.aborted) setOptions(value);
      })
      .catch((e) => {
        if (!controller.signal.aborted)
          setShopError(errorMessage(e, "加载店铺失败"));
      });
    return () => controller.abort();
  }, [accountId]);
  const isSoldAccount = form.status === ACCOUNT_STATUS.sold;
  const isReadOnly = mode === "view" || isSoldAccount;
  const formTitle = `${isReadOnly ? "查看" : accountId ? "编辑" : "新建"} CODM 账号`;
  const [attributeDefinitions, setAttributeDefinitions] = useState<
    GameAttributeDefinition[]
  >([]);
  const [emailKeyword, setEmailKeyword] = useState("");
  const [emailOptions, setEmailOptions] = useState<AdminEmail[]>([]);
  const [loading, setLoading] = useState(Boolean(accountId));
  const [attributesLoading, setAttributesLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [searchingEmails, setSearchingEmails] = useState(false);
  const [imageUploading, setImageUploading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const visibleAttributeDefinitions = useMemo(
    () =>
      attributeDefinitions.filter((definition) => {
        if (definition.enabled) {
          return true;
        }

        if (!accountId) {
          return false;
        }

        const value = form.attributes[definition.attrKey];

        return value !== undefined && value !== "";
      }),
    [accountId, attributeDefinitions, form.attributes],
  );

  useEffect(() => {
    onBusyChange?.(saving || imageUploading);

    return () => onBusyChange?.(false);
  }, [imageUploading, onBusyChange, saving]);

  useEffect(() => {
    setAttributesLoading(true);

    fetchAttributeDefinitions(gameKey)
      .then((definitions) => setAttributeDefinitions(definitions))
      .catch((loadError) => {
        toast.error(errorMessage(loadError, "加载属性配置失败"));
      })
      .finally(() => setAttributesLoading(false));
  }, [gameKey]);

  useEffect(() => {
    if (!accountId) {
      return;
    }

    setLoading(true);
    fetchAccount(accountId, gameKey)
      .then((account) =>
        setForm({
          serialNumber: account.serialNumber,
          images: account.images,
          attributes: account.attributes,
          price: account.price,
          costPrice: account.costPrice,
          soldPrice: account.soldPrice ?? 0,
          soldAt: account.soldAt ?? "",
          title: account.title,
          description: account.description,
          xianyuUrl: account.xianyuUrl,
          email: account.email,
          status: account.status,
        }),
      )
      .then(() => setLoadFailed(false))
      .catch((loadError) => {
        setLoadFailed(true);
        toast.error(errorMessage(loadError, "加载失败"));
      })
      .finally(() => setLoading(false));
  }, [accountId, gameKey]);

  function updateForm(patch: Partial<AccountFormState>) {
    setForm((current) => ({ ...current, ...patch }));
  }

  function updateAttribute(
    key: string,
    value: AccountAttributePrimitive | undefined,
  ) {
    setForm((current) => {
      const attributes = { ...current.attributes };

      if (value === undefined || value === "") {
        delete attributes[key];
      } else {
        attributes[key] = value;
      }

      return { ...current, attributes };
    });
  }

  async function searchEmails() {
    if (searchingEmails) {
      return;
    }

    setSearchingEmails(true);

    try {
      const result = await fetchEmails({
        game_key: gameKey,
        keyword: emailKeyword,
        limit: 20,
        page: 1,
      });
      setEmailOptions(result.list);
    } catch (searchError) {
      toast.error(errorMessage(searchError, "搜索失败"));
    } finally {
      setSearchingEmails(false);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isReadOnly || saving || imageUploading || loadFailed) {
      return;
    }

    setSaving(true);

    try {
      const writableStatus: AccountWritableStatus =
        form.status === ACCOUNT_STATUS.unlisted
          ? ACCOUNT_STATUS.unlisted
          : ACCOUNT_STATUS.listed;
      const publishShopIds =
        options?.enabled && !options.locked
          ? options.shops
              .filter((shop) => shop.selected && shop.valid)
              .map((shop) => shop.id)
          : undefined;
      if (
        writableStatus === ACCOUNT_STATUS.listed &&
        (!options || publishShopIds?.length === 0)
      )
        throw new Error(shopError || "请等待店铺加载并选择至少一家有效店铺");
      const payload = {
        publishShopIds: publishShopIds?.length ? publishShopIds : undefined,
        serialNumber: form.serialNumber.trim() || undefined,
        images: form.images,
        attributes: form.attributes,
        price: form.price,
        costPrice: form.costPrice,
        title: form.title,
        description: form.description,
        email: form.email.trim() || undefined,
        status: writableStatus,
        xianyuUrl: form.xianyuUrl.trim() || undefined,
      };

      const saved = accountId
        ? await updateAccount(accountId, { ...payload, gameKey })
        : await createAccount({ ...payload, gameKey });
      if (
        saved.xianyuSync &&
        !["cancelled", "confirmed"].includes(saved.xianyuSync)
      )
        toast.warning("账号已保存，闲鱼尚未确认，请查看闲鱼管理中的发布记录");
      else toast.success(accountId ? "账号已保存" : "账号已创建");
      window.dispatchEvent(new Event(ADMIN_ACCOUNTS_CHANGED_EVENT));

      if (isModal) {
        router.back();
      } else {
        router.push("/accounts");
        router.refresh();
      }
    } catch (submitError) {
      toast.error(errorMessage(submitError, "保存失败"));
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <AccountFormSkeleton isModal={isModal} />;
  }

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          {!isModal ? (
            <Button asChild size="sm" variant="ghost">
              <Link href="/accounts">
                <ArrowLeft size={16} />
                返回账号列表
              </Link>
            </Button>
          ) : null}
          <h1
            className={
              isModal ? "text-xl font-bold" : "mt-2 text-2xl font-bold"
            }
          >
            {formTitle}
          </h1>
        </div>
        {isReadOnly ? (
          <Badge className="rounded-sm" variant="secondary">
            只读
          </Badge>
        ) : (
          <Button
            className="w-full sm:w-auto"
            disabled={saving || imageUploading || loadFailed}
            type="submit"
          >
            {saving ? <Spinner /> : <Save size={16} />}
            {saving ? "保存中..." : "保存账号"}
          </Button>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="order-2 space-y-4 lg:order-1">
          <Card className="rounded-md shadow-none">
            <CardHeader className="border-b border-border">
              <CardTitle className="text-base">商品图片</CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <ImageUploader
                disabled={isReadOnly}
                folder={`${gameKey}-accounts/`}
                images={form.images}
                maxCount={10}
                onUploadingChange={setImageUploading}
                onChange={(images) => updateForm({ images })}
              />
            </CardContent>
          </Card>

          <Card className="rounded-md shadow-none">
            <CardHeader className="border-b border-border">
              <CardTitle className="text-base">账号描述</CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <RichTextEditor
                readOnly={isReadOnly}
                value={form.description}
                onChange={(description) => updateForm({ description })}
              />
            </CardContent>
          </Card>
        </div>

        <Card className="order-1 h-fit rounded-md shadow-none lg:order-2">
          <CardHeader className="border-b border-border">
            <CardTitle className="text-base">基础信息</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 pt-4">
            <label className="block space-y-1.5">
              <span className="text-sm font-medium">序列号</span>
              <Input
                disabled={isReadOnly}
                placeholder="留空自动生成"
                value={form.serialNumber}
                onChange={(event) =>
                  updateForm({ serialNumber: event.target.value })
                }
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium">标题</span>
              <Input
                disabled={isReadOnly}
                required
                value={form.title}
                onChange={(event) => updateForm({ title: event.target.value })}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium">标价</span>
              <Input
                disabled={isReadOnly}
                min={0}
                required
                step="0.01"
                type="number"
                value={form.price}
                onChange={(event) =>
                  updateForm({ price: Number(event.target.value) })
                }
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium">成本价</span>
              <Input
                disabled={isReadOnly}
                min={0}
                required
                step="0.01"
                type="number"
                value={form.costPrice}
                onChange={(event) =>
                  updateForm({ costPrice: Number(event.target.value) })
                }
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium">状态</span>
              <Select
                disabled={isReadOnly}
                value={String(form.status)}
                onValueChange={(value) =>
                  updateForm({
                    status:
                      value === String(ACCOUNT_STATUS.unlisted)
                        ? ACCOUNT_STATUS.unlisted
                        : ACCOUNT_STATUS.listed,
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={String(ACCOUNT_STATUS.listed)}>
                    上架
                  </SelectItem>
                  <SelectItem value={String(ACCOUNT_STATUS.unlisted)}>
                    下架
                  </SelectItem>
                  <SelectItem value={String(ACCOUNT_STATUS.sold)}>
                    {ACCOUNT_STATUS_LABELS[ACCOUNT_STATUS.sold]}
                  </SelectItem>
                </SelectContent>
              </Select>
            </label>
            {shopError && (
              <p role="alert" className="text-sm text-destructive">
                {shopError}
              </p>
            )}
            {options?.enabled && (
              <fieldset className="space-y-2 rounded-md border p-3">
                <legend className="px-1 text-sm font-medium">
                  闲鱼发布店铺
                </legend>
                {options.locked && (
                  <p className="text-xs text-muted-foreground">
                    已关联商品沿用原店铺
                  </p>
                )}
                {options.shops.map((shop) => (
                  <label
                    key={shop.id}
                    className="flex items-center gap-2 text-sm"
                  >
                    <input
                      type="checkbox"
                      checked={shop.selected && shop.valid}
                      disabled={
                        !shop.valid || isReadOnly || options.locked || saving
                      }
                      onChange={() =>
                        setOptions({
                          ...options,
                          shops: options.shops.map((s) =>
                            s.id === shop.id
                              ? { ...s, selected: !s.selected }
                              : s,
                          ),
                        })
                      }
                    />
                    {shop.name}
                    {!shop.valid ? "（授权失效）" : ""}
                  </label>
                ))}
              </fieldset>
            )}
            {isSoldAccount ? (
              <div className="grid gap-3 border-t border-border pt-3 sm:grid-cols-2">
                <label className="block space-y-1.5">
                  <span className="text-sm font-medium">成交价</span>
                  <Input disabled value={formatPrice(form.soldPrice)} />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-sm font-medium">利润</span>
                  <Input
                    disabled
                    value={formatPrice(form.soldPrice - form.costPrice)}
                  />
                </label>
                <label className="block space-y-1.5 sm:col-span-2">
                  <span className="text-sm font-medium">售出时间</span>
                  <Input
                    disabled
                    value={form.soldAt ? formatDate(form.soldAt) : "-"}
                  />
                </label>
              </div>
            ) : null}
            {attributesLoading ? (
              <div className="space-y-2 border-t border-border pt-3">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-9 w-full" />
                <Skeleton className="h-9 w-full" />
              </div>
            ) : visibleAttributeDefinitions.length > 0 ? (
              <div className="space-y-3 border-t border-border pt-3">
                <div className="text-sm font-medium">自定义属性</div>
                {visibleAttributeDefinitions.map((definition) => (
                  <AttributeField
                    definition={definition}
                    key={definition.attrKey}
                    value={form.attributes[definition.attrKey]}
                    disabled={isReadOnly}
                    onChange={(value) =>
                      updateAttribute(definition.attrKey, value)
                    }
                  />
                ))}
              </div>
            ) : null}
            <label className="block space-y-1.5">
              <span className="text-sm font-medium">闲鱼链接</span>
              <Input
                disabled={isReadOnly}
                placeholder="https://..."
                value={form.xianyuUrl}
                onChange={(event) =>
                  updateForm({ xianyuUrl: event.target.value })
                }
              />
            </label>
            <div className="space-y-2">
              <label className="block space-y-1.5">
                <span className="text-sm font-medium">绑定邮箱</span>
                <Input
                  disabled={isReadOnly}
                  required
                  value={form.email}
                  onChange={(event) =>
                    updateForm({ email: event.target.value })
                  }
                />
              </label>
              {!isReadOnly ? (
                <div className="flex gap-2">
                  <Input
                    className="min-w-0"
                    placeholder="搜索邮箱"
                    value={emailKeyword}
                    onChange={(event) => setEmailKeyword(event.target.value)}
                  />
                  <Button
                    className="bg-neutral-950 text-white hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-950 dark:hover:bg-neutral-200"
                    disabled={searchingEmails}
                    aria-label="搜索邮箱"
                    title="搜索邮箱"
                    type="button"
                    onClick={searchEmails}
                  >
                    {searchingEmails ? <Spinner /> : <Search size={16} />}
                  </Button>
                </div>
              ) : null}
              {!isReadOnly && emailOptions.length > 0 ? (
                <div className="max-h-56 overflow-y-auto rounded-md border border-border">
                  {emailOptions.map((email) => (
                    <button
                      key={email.id}
                      className="flex w-full items-center justify-between gap-2 border-b border-border px-3 py-2 text-left text-sm last:border-b-0 hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
                      disabled={email.bindStatus === EMAIL_BIND_STATUS.bound}
                      type="button"
                      onClick={() => updateForm({ email: email.email })}
                    >
                      <span className="min-w-0 truncate">{email.email}</span>
                      <EmailBindStatusBadge bindStatus={email.bindStatus} />
                    </button>
                  ))}
                </div>
              ) : !isReadOnly ? (
                <Badge className="rounded-sm font-normal" variant="secondary">
                  可直接输入邮箱，也可搜索后选择未绑定邮箱
                </Badge>
              ) : null}
            </div>
          </CardContent>
        </Card>
      </div>
    </form>
  );
}

function AttributeField({
  disabled = false,
  definition,
  onChange,
  value,
}: {
  disabled?: boolean;
  definition: GameAttributeDefinition;
  onChange: (value: AccountAttributePrimitive | undefined) => void;
  value: AccountAttributePrimitive | undefined;
}) {
  if (definition.type === "select") {
    const selectValue = typeof value === "string" ? value : EMPTY_SELECT_VALUE;
    const currentValueOption =
      typeof value === "string" &&
      value &&
      !definition.options.some((option) => option.value === value)
        ? { label: `当前值：${value}`, value }
        : null;

    return (
      <label className="block space-y-1.5">
        <span className="flex items-center gap-2 text-sm font-medium">
          {definition.label}
          {!definition.enabled ? (
            <Badge className="rounded-sm" variant="secondary">
              已停用
            </Badge>
          ) : null}
        </span>
        <Select
          disabled={disabled}
          value={selectValue}
          onValueChange={(nextValue) =>
            onChange(nextValue === EMPTY_SELECT_VALUE ? undefined : nextValue)
          }
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={EMPTY_SELECT_VALUE}>未选择</SelectItem>
            {currentValueOption ? (
              <SelectItem value={currentValueOption.value}>
                {currentValueOption.label}
              </SelectItem>
            ) : null}
            {definition.options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>
    );
  }

  return (
    <label className="block space-y-1.5">
      <span className="flex items-center gap-2 text-sm font-medium">
        <span>
          {definition.label}
          {definition.unit ? `（${definition.unit}）` : ""}
        </span>
        {!definition.enabled ? (
          <Badge className="rounded-sm" variant="secondary">
            已停用
          </Badge>
        ) : null}
      </span>
      <Input
        disabled={disabled}
        min={0}
        step={1}
        type="number"
        value={typeof value === "number" ? value : ""}
        onChange={(event) => {
          const nextValue = event.target.value;

          onChange(nextValue ? Number(nextValue) : undefined);
        }}
      />
    </label>
  );
}

function AccountFormSkeleton({ isModal }: { isModal: boolean }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          {!isModal ? <Skeleton className="h-8 w-32" /> : null}
          <Skeleton className={isModal ? "h-7 w-28" : "h-8 w-32"} />
        </div>
        <Skeleton className="h-9 w-full sm:w-28" />
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="order-2 space-y-4 lg:order-1">
          <Card className="rounded-md shadow-none">
            <CardHeader className="border-b border-border">
              <Skeleton className="h-4 w-20" />
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-2 pt-4 sm:grid-cols-4">
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="aspect-square" />
              ))}
            </CardContent>
          </Card>
          <Card className="rounded-md shadow-none">
            <CardHeader className="border-b border-border">
              <Skeleton className="h-4 w-20" />
            </CardHeader>
            <CardContent className="space-y-3 pt-4">
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
            </CardContent>
          </Card>
        </div>
        <Card className="order-1 h-fit rounded-md shadow-none lg:order-2">
          <CardHeader className="border-b border-border">
            <Skeleton className="h-4 w-20" />
          </CardHeader>
          <CardContent className="space-y-3 pt-4">
            {Array.from({ length: 7 }).map((_, index) => (
              <div key={index} className="space-y-1.5">
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-9 w-full" />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
