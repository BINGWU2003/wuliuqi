"use client";

import {
  ACCOUNT_STATUS,
  ACCOUNT_STATUS_LABELS,
  DEFAULT_GAME_KEY,
  EMAIL_BIND_STATUS,
  GAME_KEY,
} from "@wuliuqi/types";
import type {
  AccountAttributePrimitive,
  AccountAttributes,
  AccountStatus,
  AccountWritableStatus,
  AdminEmail,
  GameAttributeDefinition,
  GameKey,
} from "@wuliuqi/types";
import { Badge } from "@wuliuqi/ui/components/badge";
import { Button } from "@wuliuqi/ui/components/button";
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
import {
  EmailBindStatusBadge,
  StudioStatusBadge,
} from "@/components/status-badge";
import {
  StudioPageHeader,
  StudioSectionPanel,
} from "@/components/studio-primitives";
import {
  createAccount,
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
const gameOptions: Array<{ label: string; value: GameKey }> = [
  { label: "CODM", value: GAME_KEY.codm },
  { label: "三国杀", value: GAME_KEY.sanguosha },
];

export function AccountForm({
  accountId,
  initialGameKey = DEFAULT_GAME_KEY,
  lockGame = false,
  mode = "edit",
  onBusyChange,
  presentation = "page",
}: {
  accountId?: number;
  initialGameKey?: GameKey;
  lockGame?: boolean;
  mode?: AccountFormMode;
  onBusyChange?: (busy: boolean) => void;
  presentation?: AccountFormPresentation;
}) {
  const router = useRouter();
  const isModal = presentation === "modal";
  const [gameKey, setGameKey] = useState<GameKey>(initialGameKey);
  const gameLabel = gameKey === GAME_KEY.sanguosha ? "三国杀" : "CODM";
  const [form, setForm] = useState<AccountFormState>(emptyForm);
  const isSoldAccount = form.status === ACCOUNT_STATUS.sold;
  const isReadOnly = mode === "view" || isSoldAccount;
  const formTitle = `${isReadOnly ? "查看" : accountId ? "编辑" : "新建"}${lockGame ? ` ${gameLabel}` : ""}账号`;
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
      const payload = {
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

      if (accountId) {
        await updateAccount(accountId, { ...payload, gameKey });
      } else {
        await createAccount({ ...payload, gameKey });
      }

      toast.success(accountId ? "账号已保存" : "账号已创建");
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
    <form
      className={isModal ? "flex min-h-full flex-col gap-4" : "space-y-4"}
      onSubmit={handleSubmit}
    >
      {!isModal ? (
        <StudioPageHeader
          actions={
            <>
              <Button asChild size="sm" variant="outline">
                <Link href="/accounts">
                  <ArrowLeft className="size-3.5" />
                  返回列表
                </Link>
              </Button>
              {isReadOnly ? (
                <StudioStatusBadge tone="neutral">只读</StudioStatusBadge>
              ) : (
                <Button
                  disabled={saving || imageUploading || loadFailed}
                  size="sm"
                  type="submit"
                  variant="brand"
                >
                  {saving ? (
                    <Spinner className="size-3.5" />
                  ) : (
                    <Save className="size-3.5" />
                  )}
                  {saving ? "保存中..." : "保存账号"}
                </Button>
              )}
            </>
          }
          description="维护账号基础资料、自定义属性、商品图片与详情描述"
          title={formTitle}
        />
      ) : isReadOnly ? (
        <div className="flex items-center justify-between rounded-md border border-border bg-surface-subtle/60 px-3 py-2 text-xs text-muted-foreground">
          <span>当前账号处于只读状态（已售或查看模式），不可编辑</span>
          <StudioStatusBadge tone="neutral">只读</StudioStatusBadge>
        </div>
      ) : null}

      <div
        className={
          isModal
            ? "flex-1 space-y-4"
            : "grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]"
        }
      >
        <StudioSectionPanel
          bodyClassName="space-y-3"
          className={isModal ? "" : "order-1 h-fit lg:order-2"}
          title="基础信息"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-foreground">游戏</span>
              <Select
                disabled={Boolean(accountId) || lockGame || isReadOnly}
                value={gameKey}
                onValueChange={(value) => {
                  setGameKey(value as GameKey);
                  setForm(emptyForm);
                  setEmailOptions([]);
                }}
              >
                <SelectTrigger className="h-8 bg-background text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {gameOptions.map((game) => (
                    <SelectItem key={game.value} value={game.value}>
                      {game.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-foreground">序列号</span>
              <Input
                className="h-8 bg-background font-mono text-xs tabular-nums"
                disabled={isReadOnly}
                placeholder="留空自动生成"
                value={form.serialNumber}
                onChange={(event) =>
                  updateForm({ serialNumber: event.target.value })
                }
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-foreground">标题</span>
            <Input
              className="h-8 bg-background text-xs"
              disabled={isReadOnly}
              required
              value={form.title}
              onChange={(event) => updateForm({ title: event.target.value })}
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-foreground">标价</span>
              <Input
                className="h-8 bg-background font-mono text-xs tabular-nums"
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
              <span className="text-xs font-medium text-foreground">成本价</span>
              <Input
                className="h-8 bg-background font-mono text-xs tabular-nums"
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
              <span className="text-xs font-medium text-foreground">状态</span>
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
                <SelectTrigger className="h-8 bg-background text-xs">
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
          </div>

          {isSoldAccount ? (
            <div className="grid gap-3 border-t border-border pt-3 sm:grid-cols-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  成交价
                </span>
                <Input
                  className="h-8 font-mono text-xs tabular-nums"
                  disabled
                  value={formatPrice(form.soldPrice)}
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  利润
                </span>
                <Input
                  className="h-8 font-mono text-xs tabular-nums"
                  disabled
                  value={formatPrice(form.soldPrice - form.costPrice)}
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  售出时间
                </span>
                <Input
                  className="h-8 font-mono text-xs tabular-nums"
                  disabled
                  value={form.soldAt ? formatDate(form.soldAt) : "—"}
                />
              </label>
            </div>
          ) : null}

          {attributesLoading ? (
            <div className="space-y-2 border-t border-border pt-3">
              <Skeleton className="h-4 w-20" />
              <div className="grid gap-3 sm:grid-cols-2">
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
              </div>
            </div>
          ) : visibleAttributeDefinitions.length > 0 ? (
            <div className="space-y-2.5 border-t border-border pt-3">
              <div className="text-xs font-medium text-muted-foreground">
                自定义属性
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {visibleAttributeDefinitions.map((definition) => (
                  <AttributeField
                    definition={definition}
                    disabled={isReadOnly}
                    key={definition.attrKey}
                    value={form.attributes[definition.attrKey]}
                    onChange={(value) =>
                      updateAttribute(definition.attrKey, value)
                    }
                  />
                ))}
              </div>
            </div>
          ) : null}

          <label className="block space-y-1.5 border-t border-border pt-3">
            <span className="text-xs font-medium text-foreground">闲鱼链接</span>
            <Input
              className="h-8 bg-background font-mono text-xs"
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
              <span className="text-xs font-medium text-foreground">
                绑定邮箱
              </span>
              <Input
                className="h-8 bg-background font-mono text-xs"
                disabled={isReadOnly}
                required
                value={form.email}
                onChange={(event) => updateForm({ email: event.target.value })}
              />
            </label>
            {!isReadOnly ? (
              <div className="flex gap-1.5">
                <Input
                  className="h-8 min-w-0 bg-background font-mono text-xs"
                  placeholder="搜索已有邮箱..."
                  value={emailKeyword}
                  onChange={(event) => setEmailKeyword(event.target.value)}
                />
                <Button
                  aria-label="搜索邮箱"
                  className="h-8 shrink-0 px-3 text-xs"
                  disabled={searchingEmails}
                  size="sm"
                  title="搜索邮箱"
                  type="button"
                  variant="secondary"
                  onClick={searchEmails}
                >
                  {searchingEmails ? (
                    <Spinner className="size-3.5" />
                  ) : (
                    <Search className="size-3.5" />
                  )}
                  搜索
                </Button>
              </div>
            ) : null}
            {!isReadOnly && emailOptions.length > 0 ? (
              <div className="studio-scrollbar max-h-48 overflow-y-auto rounded-md border border-border bg-background">
                {emailOptions.map((email) => (
                  <button
                    className="flex w-full items-center justify-between gap-2 border-b border-border/70 px-3 py-1.5 text-left text-xs last:border-b-0 hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50"
                    disabled={email.bindStatus === EMAIL_BIND_STATUS.bound}
                    key={email.id}
                    type="button"
                    onClick={() => updateForm({ email: email.email })}
                  >
                    <span className="min-w-0 truncate font-mono">
                      {email.email}
                    </span>
                    <EmailBindStatusBadge bindStatus={email.bindStatus} />
                  </button>
                ))}
              </div>
            ) : !isReadOnly ? (
              <p className="text-[11px] text-muted-foreground">
                可直接输入邮箱，也可通过上方搜索框选择未绑定邮箱
              </p>
            ) : null}
          </div>
        </StudioSectionPanel>

        <div className={isModal ? "space-y-4" : "order-2 space-y-4 lg:order-1"}>
          <StudioSectionPanel
            description="最多上传 10 张，点击缩略图支持大图预览与水印下载"
            title="商品图片"
          >
            <ImageUploader
              disabled={isReadOnly}
              folder={`${gameKey}-accounts/`}
              images={form.images}
              maxCount={10}
              onChange={(images) => updateForm({ images })}
              onUploadingChange={setImageUploading}
            />
          </StudioSectionPanel>

          <StudioSectionPanel title="账号描述">
            <RichTextEditor
              readOnly={isReadOnly}
              value={form.description}
              onChange={(description) => updateForm({ description })}
            />
          </StudioSectionPanel>
        </div>
      </div>

      {isModal ? (
        <div className="sticky -bottom-4 -mx-4 mt-auto flex items-center justify-end gap-2 border-t border-border bg-sidebar/95 px-4 py-3 backdrop-blur sm:-bottom-5 sm:-mx-5 sm:px-5">
          <Button
            disabled={saving || imageUploading}
            size="sm"
            type="button"
            variant="outline"
            onClick={() => router.back()}
          >
            {isReadOnly ? "关闭" : "取消"}
          </Button>
          {!isReadOnly ? (
            <Button
              disabled={saving || imageUploading || loadFailed}
              size="sm"
              type="submit"
              variant="brand"
            >
              {saving ? (
                <Spinner className="size-3.5" />
              ) : (
                <Save className="size-3.5" />
              )}
              {saving ? "保存中..." : "保存账号"}
            </Button>
          ) : null}
        </div>
      ) : null}
    </form>
  );
}

export function CodmAccountForm({
  accountId,
  mode,
  onBusyChange,
  presentation,
}: {
  accountId?: number;
  mode?: AccountFormMode;
  onBusyChange?: (busy: boolean) => void;
  presentation?: AccountFormPresentation;
}) {
  return (
    <AccountForm
      accountId={accountId}
      initialGameKey={GAME_KEY.codm}
      lockGame
      mode={mode}
      presentation={presentation}
      onBusyChange={onBusyChange}
    />
  );
}

export function SanguoshaAccountForm({
  accountId,
  mode,
  onBusyChange,
  presentation,
}: {
  accountId?: number;
  mode?: AccountFormMode;
  onBusyChange?: (busy: boolean) => void;
  presentation?: AccountFormPresentation;
}) {
  return (
    <AccountForm
      accountId={accountId}
      initialGameKey={GAME_KEY.sanguosha}
      lockGame
      mode={mode}
      presentation={presentation}
      onBusyChange={onBusyChange}
    />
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
        <span className="flex items-center gap-1.5 text-xs font-medium text-foreground">
          {definition.label}
          {!definition.enabled ? (
            <Badge
              className="rounded-sm px-1.5 py-0 text-[10px]"
              variant="secondary"
            >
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
          <SelectTrigger className="h-8 bg-background text-xs">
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
      <span className="flex items-center gap-1.5 text-xs font-medium text-foreground">
        <span>
          {definition.label}
          {definition.unit ? `（${definition.unit}）` : ""}
        </span>
        {!definition.enabled ? (
          <Badge
            className="rounded-sm px-1.5 py-0 text-[10px]"
            variant="secondary"
          >
            已停用
          </Badge>
        ) : null}
      </span>
      <Input
        className="h-8 bg-background font-mono text-xs tabular-nums"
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
      {!isModal ? (
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <Skeleton className="h-6 w-32" />
            <Skeleton className="h-3.5 w-52" />
          </div>
          <Skeleton className="h-8 w-24" />
        </div>
      ) : null}
      <div className="rounded-md border border-border bg-card p-4 space-y-3">
        <Skeleton className="h-4 w-20" />
        <div className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 6 }).map((_, index) => (
            <div className="space-y-1.5" key={index}>
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-8 w-full" />
            </div>
          ))}
        </div>
      </div>
      <div className="rounded-md border border-border bg-card p-4 space-y-3">
        <Skeleton className="h-4 w-20" />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton className="aspect-square" key={index} />
          ))}
        </div>
      </div>
    </div>
  );
}
