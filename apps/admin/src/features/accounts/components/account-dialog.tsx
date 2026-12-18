"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { publicationOptions } from "@wuliuqi/domain";
import {
  ACCOUNT_STATUS,
  ACCOUNT_STATUS_LABELS,
  DEFAULT_GAME_KEY,
  EMAIL_BIND_STATUS,
  type AccountAttributePrimitive,
  type AccountAttributes,
  type AccountWritableStatus,
  type AdminEmail,
  type GameAttributeDefinition,
} from "@wuliuqi/types";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Icons } from "@/components/icons";
import { ImageUploader } from "@/components/image-uploader";
import { RichTextEditor } from "@/components/rich-text-editor";
import { EmailStatusBadge } from "@/components/status-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  createAccount,
  fetchAccount,
  fetchAttributeDefinitions,
  fetchEmails,
  requestJson,
  updateAccount,
} from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";
import { useAppForm } from "@/lib/form";
import { formatDate, formatPrice } from "@/lib/format";

const EMPTY_SELECT_VALUE = "__empty";

const accountFormSchema = z.object({
  serialNumber: z.string(),
  images: z.array(z.string()),
  attributes: z.record(z.string(), z.union([z.string(), z.number()])),
  price: z.number({ error: "请输入标价" }).min(0, "标价不能小于 0"),
  costPrice: z.number({ error: "请输入成本价" }).min(0, "成本价不能小于 0"),
  title: z.string().trim().min(1, "请输入账号标题"),
  description: z.string(),
  xianyuUrl: z.string(),
  email: z.string().trim().min(1, "请输入或选择绑定邮箱"),
  status: z.string().min(1, "请选择账号状态"),
});

type AccountFormValues = {
  serialNumber: string;
  images: string[];
  attributes: AccountAttributes;
  price: number | undefined;
  costPrice: number | undefined;
  title: string;
  description: string;
  xianyuUrl: string;
  email: string;
  status: string;
};

const EMPTY_VALUES: AccountFormValues = {
  serialNumber: "",
  images: [],
  attributes: {},
  price: 0,
  costPrice: 0,
  title: "",
  description: "",
  xianyuUrl: "",
  email: "",
  status: String(ACCOUNT_STATUS.listed),
};

export function AccountDialog({
  open,
  accountId,
  mode = "edit",
  review,
  onClose,
}: {
  open: boolean;
  accountId?: number;
  mode?: "edit" | "view";
  review?: {
    itemId: string;
    version: string;
    shop: string;
    values: AccountFormValues;
    remote: {
      title: string;
      description: string;
      priceCents: number;
      images: string[];
      status: number;
    };
  };
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const gameKey = DEFAULT_GAME_KEY;

  const [shop, setShop] = useState<string>();
  const [emailKeyword, setEmailKeyword] = useState("");
  const [emailOptions, setEmailOptions] = useState<AdminEmail[]>([]);
  const [searchingEmails, setSearchingEmails] = useState(false);
  const [imageUploading, setImageUploading] = useState(false);

  const accountQuery = useQuery({
    queryKey: ["accounts", "detail", accountId],
    queryFn: () => fetchAccount(accountId!, gameKey),
    enabled: open && Boolean(accountId),
  });

  const definitionsQuery = useQuery({
    queryKey: ["attribute-definitions", gameKey],
    queryFn: () => fetchAttributeDefinitions(gameKey),
    enabled: open,
  });

  const pubOptionsQuery = useQuery({
    queryKey: ["xianyu", "options", accountId ?? "new"],
    queryFn: () =>
      requestJson<Awaited<ReturnType<typeof publicationOptions>>>(
        `/api/xianyu?view=options${accountId ? `&accountId=${accountId}` : ""}`,
      ),
    enabled: open && !review,
    refetchOnWindowFocus: false,
    retry: false,
  });

  const saveMutation = useMutation({
    mutationFn: async (values: AccountFormValues) => {
      const writableStatus: AccountWritableStatus =
        values.status === String(ACCOUNT_STATUS.unlisted)
          ? ACCOUNT_STATUS.unlisted
          : ACCOUNT_STATUS.listed;
      const options = pubOptionsQuery.data;
      const payload = {
        gameKey,
        publishShopId: options?.locked
          ? undefined
          : shop === undefined
            ? undefined
            : shop || null,
        serialNumber: values.serialNumber.trim() || undefined,
        images: values.images,
        attributes: values.attributes,
        price: values.price ?? 0,
        costPrice: values.costPrice ?? 0,
        title: values.title.trim(),
        description: values.description,
        email: values.email.trim() || undefined,
        status: writableStatus,
        xianyuUrl: values.xianyuUrl.trim() || undefined,
      };

      if (review)
        return requestJson<Awaited<ReturnType<typeof createAccount>>>(
          "/api/xianyu",
          {
            method: "POST",
            body: JSON.stringify({
              action: "review",
              mode: "approve",
              itemId: review.itemId,
              version: review.version,
              form: payload,
            }),
          },
        );
      return accountId
        ? updateAccount(accountId, payload)
        : createAccount(payload);
    },
    onSuccess: (saved) => {
      if (
        saved.xianyuSync &&
        !["cancelled", "confirmed"].includes(saved.xianyuSync)
      ) {
        toast.warning("账号已保存，闲鱼尚未确认，请查看闲鱼管理中的同步日志");
      } else {
        toast.success(accountId ? "账号已保存" : "账号已创建");
      }
      void queryClient.invalidateQueries({ queryKey: ["accounts"] });
      void queryClient.invalidateQueries({ queryKey: ["statistics"] });
      void queryClient.invalidateQueries({ queryKey: ["emails"] });
      void queryClient.invalidateQueries({ queryKey: ["xianyu"] });
      onClose();
    },
    onError: (err) => {
      toast.error(errorMessage(err, "保存失败"));
    },
  });

  const isSoldAccount = accountQuery.data?.status === ACCOUNT_STATUS.sold;
  const isReadOnly = mode === "view" || isSoldAccount;

  const form = useAppForm({
    defaultValues: EMPTY_VALUES,
    validators: {
      onSubmit: accountFormSchema,
    },
    onSubmit: async ({ value }) => {
      if (isReadOnly || imageUploading) return;
      await saveMutation.mutateAsync(value);
    },
  });

  useEffect(() => {
    if (!open) return;
    setShop(undefined);
    setEmailKeyword("");
    setEmailOptions([]);
    if (!accountId) {
      form.reset(review?.values ?? EMPTY_VALUES);
    }
  }, [open, accountId, form, review]);

  useEffect(() => {
    if (!open || !accountId || !accountQuery.data) return;
    const acc = accountQuery.data;
    form.reset({
      serialNumber: acc.serialNumber,
      images: acc.images,
      attributes: acc.attributes,
      price: acc.price,
      costPrice: acc.costPrice,
      title: acc.title,
      description: acc.description,
      xianyuUrl: acc.xianyuUrl,
      email: acc.email,
      status: String(acc.status),
    });
  }, [open, accountId, accountQuery.data, form]);

  const dialogTitle = isReadOnly
    ? "查看 CODM 账号"
    : accountId
      ? "编辑 CODM 账号"
      : "新建 CODM 账号";

  const isBusy = saveMutation.isPending || imageUploading;
  const isLoading = Boolean(accountId) && accountQuery.isLoading;
  const loadFailed = Boolean(accountId) && accountQuery.isError;

  const statusOptions = [
    { value: String(ACCOUNT_STATUS.listed), label: "上架" },
    { value: String(ACCOUNT_STATUS.unlisted), label: "下架" },
    ...(isSoldAccount
      ? [
          {
            value: String(ACCOUNT_STATUS.sold),
            label: ACCOUNT_STATUS_LABELS[ACCOUNT_STATUS.sold],
          },
        ]
      : []),
  ];

  async function searchEmails() {
    if (searchingEmails) return;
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

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !isBusy) {
          onClose();
        }
      }}
    >
      <DialogContent
        showCloseButton={!isBusy}
        className="flex h-[92dvh] max-h-[92dvh] w-[calc(100vw-1.5rem)] max-w-5xl flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl"
      >
        <DialogHeader className="shrink-0 border-b px-6 py-4 pr-12">
          <div className="flex items-center gap-2">
            <DialogTitle>{dialogTitle}</DialogTitle>
            {isReadOnly ? <Badge variant="secondary">只读</Badge> : null}
          </div>
          <DialogDescription>
            {accountId
              ? "维护账号基础信息、图片素材、属性配置、绑定邮箱与详细描述。"
              : "填写并发布新的 CODM 账号，序列号留空将自动递增生成。"}
          </DialogDescription>
        </DialogHeader>

        <form
          id="account-editor-form"
          onSubmit={(e) => {
            e.preventDefault();
            void form.handleSubmit();
          }}
          className="min-h-0 flex-1 overflow-y-auto px-6 py-5"
        >
          {isLoading ? (
            <AccountFormSkeleton />
          ) : loadFailed ? (
            <Alert variant="destructive">
              <Icons.alertCircle className="size-4" />
              <AlertDescription>
                {errorMessage(accountQuery.error, "加载账号详情失败")}
              </AlertDescription>
            </Alert>
          ) : (
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
              <div className="order-2 space-y-5 lg:order-1">
                <Card className="shadow-none">
                  <CardHeader className="border-b py-3">
                    <CardTitle className="text-sm font-semibold">
                      商品图片
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="pt-4">
                    <form.Field name="images">
                      {(field) => (
                        <ImageUploader
                          disabled={isReadOnly}
                          folder={`${gameKey}-accounts/`}
                          images={field.state.value}
                          maxCount={10}
                          onUploadingChange={setImageUploading}
                          onChange={(images) => field.handleChange(images)}
                        />
                      )}
                    </form.Field>
                  </CardContent>
                </Card>

                <Card className="shadow-none">
                  <CardHeader className="border-b py-3">
                    <CardTitle className="text-sm font-semibold">
                      账号描述
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="pt-4">
                    <form.Field name="description">
                      {(field) => (
                        <RichTextEditor
                          readOnly={isReadOnly}
                          value={field.state.value}
                          onChange={(description) =>
                            field.handleChange(description)
                          }
                        />
                      )}
                    </form.Field>
                  </CardContent>
                </Card>
              </div>

              <Card className="order-1 h-fit shadow-none lg:order-2">
                <CardHeader className="border-b py-3">
                  <CardTitle className="text-sm font-semibold">
                    基础信息
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-4">
                  <FieldGroup className="gap-3.5">
                    <form.AppField name="serialNumber">
                      {(field) => (
                        <field.TextField
                          label="序列号"
                          disabled={isReadOnly}
                          placeholder="留空自动生成"
                        />
                      )}
                    </form.AppField>

                    <form.AppField name="title">
                      {(field) => (
                        <field.TextField
                          label="标题"
                          required
                          disabled={isReadOnly}
                          placeholder="请输入账号标题"
                        />
                      )}
                    </form.AppField>

                    <div className="grid grid-cols-2 gap-3">
                      <form.AppField name="price">
                        {(field) => (
                          <field.TextField
                            label="标价（元）"
                            required
                            disabled={isReadOnly}
                            min={0}
                            step="0.01"
                            type="number"
                          />
                        )}
                      </form.AppField>
                      <form.AppField name="costPrice">
                        {(field) => (
                          <field.TextField
                            label="成本价（元）"
                            required
                            disabled={isReadOnly}
                            min={0}
                            step="0.01"
                            type="number"
                          />
                        )}
                      </form.AppField>
                    </div>

                    {review && (
                      <details className="text-sm">
                        <summary>
                          对照闲鱼原商品 · ¥{review.remote.priceCents / 100}
                        </summary>
                        <b>{review.remote.title}</b>
                        <p className="whitespace-pre-wrap">
                          {review.remote.description}
                        </p>
                        {review.remote.images.map((url, i) => (
                          <a
                            key={url}
                            className="mr-2 underline"
                            target="_blank"
                            rel="noreferrer"
                            href={url}
                          >
                            原图 {i + 1}
                          </a>
                        ))}
                      </details>
                    )}
                    <form.AppField name="status">
                      {(field) => (
                        <field.SelectField
                          label="状态"
                          disabled={isReadOnly}
                          options={statusOptions}
                        />
                      )}
                    </form.AppField>

                    <Field>
                      <FieldLabel>发布店铺</FieldLabel>
                      {review ? (
                        <span>{review.shop} · 原商品</span>
                      ) : pubOptionsQuery.data?.locked ? (
                        <span>
                          {pubOptionsQuery.data.shops[0]?.name ?? "待核对"} ·
                          已锁定
                        </span>
                      ) : (
                        <select
                          className="bg-background w-full rounded-md border p-2 text-sm"
                          disabled={
                            isReadOnly ||
                            saveMutation.isPending ||
                            !pubOptionsQuery.data?.enabled
                          }
                          value={shop ?? accountQuery.data?.publishShopId ?? ""}
                          onChange={(e) => setShop(e.target.value)}
                        >
                          <option value="">仅商城销售</option>
                          {accountQuery.data?.publishShopId &&
                            !pubOptionsQuery.data?.shops.some(
                              (s) => s.id === accountQuery.data?.publishShopId,
                            ) && (
                              <option
                                disabled
                                value={accountQuery.data.publishShopId}
                              >
                                原店铺 · 授权待核实
                              </option>
                            )}
                          {pubOptionsQuery.data?.shops.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                              {!s.template ? "（缺少发布模板）" : ""}
                            </option>
                          ))}
                        </select>
                      )}
                      {pubOptionsQuery.error && (
                        <p className="text-destructive text-xs">
                          店铺加载失败，已保留原选择
                        </p>
                      )}
                    </Field>
                    {isSoldAccount && accountQuery.data ? (
                      <div className="border-border grid grid-cols-2 gap-3 border-t pt-3">
                        <Field>
                          <FieldLabel>成交价</FieldLabel>
                          <Input
                            disabled
                            value={formatPrice(
                              accountQuery.data.soldPrice ?? 0,
                            )}
                          />
                        </Field>
                        <Field>
                          <FieldLabel>毛利润</FieldLabel>
                          <Input
                            disabled
                            value={formatPrice(
                              (accountQuery.data.soldPrice ?? 0) -
                                accountQuery.data.costPrice,
                            )}
                          />
                        </Field>
                        <Field className="col-span-2">
                          <FieldLabel>售出时间</FieldLabel>
                          <Input
                            disabled
                            value={
                              accountQuery.data.soldAt
                                ? formatDate(accountQuery.data.soldAt)
                                : "-"
                            }
                          />
                        </Field>
                      </div>
                    ) : null}

                    {definitionsQuery.isLoading ? (
                      <div className="border-border space-y-2 border-t pt-3">
                        <Skeleton className="h-4 w-20" />
                        <Skeleton className="h-9 w-full" />
                      </div>
                    ) : (
                      <form.Field name="attributes">
                        {(field) => {
                          const visibleDefs = (
                            definitionsQuery.data ?? []
                          ).filter((def) => {
                            if (def.enabled) return true;
                            if (!accountId) return false;
                            const val = field.state.value[def.attrKey];
                            return val !== undefined && val !== "";
                          });
                          if (visibleDefs.length === 0) return null;

                          return (
                            <div className="border-border space-y-3 border-t pt-3">
                              <div className="text-sm font-medium">
                                自定义属性
                              </div>
                              {visibleDefs.map((definition) => (
                                <AttributeField
                                  key={definition.attrKey}
                                  definition={definition}
                                  value={field.state.value[definition.attrKey]}
                                  disabled={isReadOnly}
                                  onChange={(val) => {
                                    const next = { ...field.state.value };
                                    if (val === undefined || val === "") {
                                      delete next[definition.attrKey];
                                    } else {
                                      next[definition.attrKey] = val;
                                    }
                                    field.handleChange(next);
                                  }}
                                />
                              ))}
                            </div>
                          );
                        }}
                      </form.Field>
                    )}

                    <form.AppField name="xianyuUrl">
                      {(field) => (
                        <field.TextField
                          label="闲鱼链接"
                          disabled
                          placeholder="https://..."
                        />
                      )}
                    </form.AppField>

                    <div className="space-y-2">
                      <form.AppField name="email">
                        {(field) => (
                          <field.TextField
                            label="绑定邮箱"
                            required
                            disabled={isReadOnly}
                            placeholder="请输入或搜索选择邮箱"
                          />
                        )}
                      </form.AppField>

                      {!isReadOnly ? (
                        <div className="flex gap-2">
                          <Input
                            className="min-w-0"
                            placeholder="按关键字搜索邮箱..."
                            value={emailKeyword}
                            onChange={(event) =>
                              setEmailKeyword(event.target.value)
                            }
                            onKeyDown={(event) => {
                              if (event.key === "Enter") {
                                event.preventDefault();
                                void searchEmails();
                              }
                            }}
                          />
                          <Button
                            disabled={searchingEmails}
                            aria-label="搜索邮箱"
                            type="button"
                            variant="secondary"
                            onClick={() => void searchEmails()}
                          >
                            {searchingEmails ? (
                              <Icons.spinner className="size-4 animate-spin" />
                            ) : (
                              <Icons.search className="size-4" />
                            )}
                          </Button>
                        </div>
                      ) : null}

                      {!isReadOnly && emailOptions.length > 0 ? (
                        <div className="border-border max-h-48 overflow-y-auto rounded-lg border">
                          {emailOptions.map((item) => (
                            <button
                              key={item.id}
                              className="border-border hover:bg-accent flex w-full items-center justify-between gap-2 border-b px-3 py-2 text-left text-sm last:border-b-0 disabled:cursor-not-allowed disabled:opacity-50"
                              disabled={
                                item.bindStatus === EMAIL_BIND_STATUS.bound
                              }
                              type="button"
                              onClick={() =>
                                form.setFieldValue("email", item.email)
                              }
                            >
                              <span className="min-w-0 truncate">
                                {item.email}
                              </span>
                              <EmailStatusBadge status={item.bindStatus} />
                            </button>
                          ))}
                        </div>
                      ) : !isReadOnly ? (
                        <p className="text-muted-foreground text-xs">
                          可直接输入邮箱，也可搜索后点选未绑定邮箱。
                        </p>
                      ) : null}
                    </div>
                  </FieldGroup>
                </CardContent>
              </Card>
            </div>
          )}
        </form>

        <DialogFooter className="mx-0 mb-0 shrink-0 border-t px-6 py-4">
          <Button
            variant="outline"
            type="button"
            disabled={isBusy}
            onClick={onClose}
          >
            {isReadOnly ? "关闭" : "取消"}
          </Button>
          {review && (
            <Button
              type="button"
              variant="outline"
              disabled={isBusy}
              onClick={async () => {
                try {
                  await requestJson("/api/xianyu", {
                    method: "POST",
                    body: JSON.stringify({
                      action: "review",
                      mode: "save",
                      itemId: review.itemId,
                      version: review.version,
                      form: form.state.values,
                    }),
                  });
                  toast.success("已暂存，尚未写回闲鱼");
                  onClose();
                } catch (e) {
                  toast.error(errorMessage(e, "暂存失败"));
                }
              }}
            >
              暂存
            </Button>
          )}
          {!isReadOnly ? (
            <form.AppForm>
              <form.SubmitButton
                form="account-editor-form"
                disabled={imageUploading || loadFailed || isLoading}
              >
                {review ? (
                  <form.Subscribe selector={(s) => s.values.status}>
                    {(status) => (status === "1" ? "保存并上架" : "保存为下架")}
                  </form.Subscribe>
                ) : (
                  "保存账号"
                )}
              </form.SubmitButton>
            </form.AppForm>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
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

    const items = [
      { value: EMPTY_SELECT_VALUE, label: "未选择" },
      ...(currentValueOption ? [currentValueOption] : []),
      ...definition.options,
    ];

    return (
      <Field>
        <FieldLabel className="flex items-center gap-2">
          <span>{definition.label}</span>
          {!definition.enabled ? (
            <Badge variant="secondary">已停用</Badge>
          ) : null}
        </FieldLabel>
        <Select
          disabled={disabled}
          items={items}
          value={selectValue}
          onValueChange={(nextValue) =>
            onChange(
              !nextValue || nextValue === EMPTY_SELECT_VALUE
                ? undefined
                : nextValue,
            )
          }
        >
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {items.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
    );
  }

  return (
    <Field>
      <FieldLabel className="flex items-center gap-2">
        <span>
          {definition.label}
          {definition.unit ? `（${definition.unit}）` : ""}
        </span>
        {!definition.enabled ? <Badge variant="secondary">已停用</Badge> : null}
      </FieldLabel>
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
    </Field>
  );
}

function AccountFormSkeleton() {
  return (
    <div
      role="status"
      aria-label="账号表单加载中"
      className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]"
    >
      <div className="space-y-4">
        <Card className="shadow-none">
          <CardHeader className="pb-3">
            <Skeleton className="h-5 w-24" />
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-9 w-full" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-28 w-full rounded-lg" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-36 w-full rounded-lg" />
            </div>
          </CardContent>
        </Card>
        <Card className="shadow-none">
          <CardHeader className="pb-3">
            <Skeleton className="h-5 w-24" />
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="space-y-2">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-9 w-full" />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
      <div className="space-y-4">
        <Card className="shadow-none">
          <CardHeader className="pb-3">
            <Skeleton className="h-5 w-24" />
          </CardHeader>
          <CardContent className="space-y-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="space-y-2">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-9 w-full" />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
