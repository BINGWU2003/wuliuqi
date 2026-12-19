"use client";

import { BeijingDateTime, Choice } from "./product-controls";
import Link from "next/link";
import { EmailChoice } from "./email-choice";
import { ApiError } from "@/lib/validation";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  DEFAULT_GAME_KEY,
  XIANYU_REMOTE_STATUS,
  type AccountAttributePrimitive,
  type AccountAttributes,
  type GameAttributeDefinition,
} from "@wuliuqi/types";
import { useCallback, useEffect, useId, useState } from "react";
import { toast } from "sonner";
import { HelpTooltip } from "@/components/help-tooltip";
import { FormFieldLabel } from "@/components/forms/form-field-label";
import { Icons } from "@/components/icons";
import { ImageUploader } from "@/components/image-uploader";
import {
  StatusBadge,
  SyncResultBadge,
  XianyuRemoteStatusBadge,
} from "@/components/status-badge";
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
import { useManualValidation } from "@/components/forms/validation";
import { productErrors, xianyuByteLength } from "@/lib/validation";
import { Field, FieldLabel, RequiredMark } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { LoadingButton } from "@/components/ui/loading-button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  createAccount,
  fetchAccount,
  fetchAttributeDefinitions,
  fetchPublishOptions,
  suggestProductAttributes,
  updateAccount,
  type UpdateProductPayload,
} from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";
import { formatDate, formatPrice } from "@/lib/format";

const EMPTY_SELECT_VALUE = "__empty";

type FormState = {
  shopId: string;
  title: string;
  description: string;
  images: string[];
  price: string;
  publishNow: boolean;
  showInShop: boolean;
  ignored: boolean;
  attributes: AccountAttributes;
  costPrice: string;
  soldPrice: string;
  email: string;
};

const INITIAL_STATE: FormState = {
  shopId: "",
  title: "",
  description: "",
  images: [],
  price: "",
  publishNow: false,
  showInShop: false,
  ignored: false,
  attributes: {},
  costPrice: "",
  soldPrice: "",
  email: "",
};

export function AccountDialog({
  open,
  accountId,
  mode = "edit",
  onClose,
}: {
  open: boolean;
  accountId?: number;
  mode?: "edit" | "view";
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const isEdit = Boolean(accountId);
  const isView = mode === "view";

  const fieldId = useId();
  const [creating, setCreating] = useState(false);
  const [version, setVersion] = useState<number>();
  const [timed, setTimed] = useState(false);
  const [requestId, setRequestId] = useState("");
  const [initial, setInitial] = useState(INITIAL_STATE);
  const [blocked, setBlocked] = useState(false);
  const [templateId, setTemplate] = useState("");
  const [schedule, setSchedule] = useState("");
  const [remark, setRemark] = useState("");
  const [form, setForm] = useState<FormState>(INITIAL_STATE);
  const [imageUploading, setImageUploading] = useState(false);
  const accountQuery = useQuery({
    queryKey: ["accounts", "detail", accountId],
    queryFn: () => fetchAccount(accountId!, DEFAULT_GAME_KEY),
    enabled: open && isEdit,
    refetchOnWindowFocus: false,
  });

  const definitionsQuery = useQuery({
    queryKey: ["attribute-definitions", DEFAULT_GAME_KEY],
    queryFn: () => fetchAttributeDefinitions(DEFAULT_GAME_KEY),
    enabled: open,
  });

  const optionsQuery = useQuery({
    queryKey: ["xianyu", "options"],
    queryFn: fetchPublishOptions,
    enabled: open,
    staleTime: 30_000,
  });

  const [draft, setDraft] = useState<typeof accountQuery.data>();
  const product = draft ?? accountQuery.data;
  const isSold = !!product?.saleId;
  const isDeleted = product?.remoteStatus === XIANYU_REMOTE_STATUS.deleted;
  const remoteEditable =
    !isView &&
    !isSold &&
    !isDeleted &&
    (!product ||
      (product.syncState !== "verifying" &&
        !product.protection &&
        product.specType === 1 &&
        product.itemBizType === 2 &&
        product.remoteStatus !== 33));
  const templates =
    optionsQuery.data?.shops.find((shop) => shop.id === form.shopId)
      ?.templates ?? [];
  const selectTemplate = useCallback(
    (shop: string, id?: string) => {
      const t = optionsQuery.data?.shops
        .find((s) => s.id === shop)
        ?.templates.find((t) => (id !== undefined ? t.id === id : t.isDefault));
      setTemplate(t?.id ?? "");
      setVersion(t?.version);
    },
    [optionsQuery.data],
  );

  useEffect(() => {
    if (!open) {
      setDraft(undefined);
      setCreating(false);
      setForm(INITIAL_STATE);

      setRemark("");
      setSchedule("");
      setTemplate("");
      setVersion(undefined);
      setTimed(false);
      setBlocked(false);

      return;
    }
    if (!isEdit) {
      if (creating || !optionsQuery.data) return;
      setCreating(true);
      const defaultShop =
        optionsQuery.data?.shops.find((s) => s.valid)?.id ?? "";
      selectTemplate(defaultShop);
      const next = {
        ...INITIAL_STATE,
        shopId: defaultShop,
        showInShop: optionsQuery.data.autoShowInShop,
      };
      setInitial(next);
      setForm((prev) => ({
        ...prev,
        shopId: next.shopId,
        showInShop: next.showInShop,
      }));
      setRequestId(crypto.randomUUID());
      return;
    }
    if (product && !draft && !accountQuery.isFetching) {
      setDraft(product);
      setRemark(product.remark ?? "");
      setForm({
        shopId: product.shopId,
        title: product.title,
        description: product.description,
        images: product.images,
        price: String(product.price),
        publishNow: product.remoteStatus === XIANYU_REMOTE_STATUS.listed,
        showInShop: product.showInShop,
        ignored: product.ignored,
        attributes: product.attributes,
        costPrice: product.costKnown === false ? "" : String(product.costPrice),
        soldPrice:
          product.soldPrice !== undefined ? String(product.soldPrice) : "",
        email: product.email || "",
      });
    }
  }, [
    open,
    isEdit,
    product,
    draft,
    accountQuery.isFetching,
    optionsQuery.data,
    creating,
    selectTemplate,
  ]);

  const xianyuDirty = (() => {
    if (!isEdit || !product) return true;
    const priceNum = Number(form.price);
    return (
      form.title.trim() !== product.title.trim() ||
      form.description.trim() !== product.description.trim() ||
      JSON.stringify(form.images) !== JSON.stringify(product.images) ||
      !form.price.trim() ||
      priceNum !== Number(product.price)
    );
  })();

  const suggestMutation = useMutation({
    mutationFn: async (overwrite: boolean) => ({
      overwrite,
      before: form.attributes,
      res: await suggestProductAttributes(form.title, form.description, true),
    }),
    onSuccess: ({ res, overwrite, before }) => {
      const count = Object.keys(res.merged).length;
      if (count === 0) {
        toast.info("未从标题和描述中识别出可填充的游戏属性");
        return;
      }
      for (const key of Object.keys(res.merged))
        validation.clear("attributes." + key);
      setForm((prev) => ({
        ...prev,
        attributes: {
          ...prev.attributes,
          ...Object.fromEntries(
            Object.entries(res.merged).filter(
              ([k]) =>
                prev.attributes[k] === before[k] &&
                (overwrite ||
                  prev.attributes[k] === undefined ||
                  prev.attributes[k] === ""),
            ),
          ),
        },
      }));
      toast.success(`已识别 ${count} 项属性建议，请核对后保存`);
    },
    onError: (err) => toast.error(errorMessage(err, "属性识别失败")),
  });

  const localPatch: UpdateProductPayload = {};
  const costNum = form.costPrice.trim() ? Number(form.costPrice) : undefined;
  if (product) {
    if (remark !== (product.remark ?? "")) localPatch.remark = remark;
    if (form.showInShop !== product.showInShop)
      localPatch.showInShop = form.showInShop;
    if (form.ignored !== product.ignored) localPatch.ignored = form.ignored;
    if (JSON.stringify(form.attributes) !== JSON.stringify(product.attributes))
      localPatch.attributes = form.attributes;
    if (
      costNum !== undefined &&
      (product.costKnown === false || costNum !== product.costPrice)
    )
      localPatch.costPrice = costNum;
    if (costNum === undefined && product.costKnown !== false)
      localPatch.costPrice = null;
    if (form.email.trim() !== (product.email ?? ""))
      localPatch.email = form.email.trim() || null;
    if (
      isSold &&
      form.soldPrice.trim() !== "" &&
      Number(form.soldPrice) !== product.soldPrice
    )
      localPatch.soldPrice = Number(form.soldPrice);
  }
  const localDirty = Object.keys(localPatch).length > 0;
  const saveMutation = useMutation({
    mutationFn: async (mode: "edit" | "draft" | "now" | "schedule") => {
      const fields = {
        title: form.title.trim(),
        description: form.description.trim(),
        images: form.images,
        price: Number(form.price),
      };
      if (!isEdit)
        return createAccount({
          ...fields,
          shopId: form.shopId,
          templateId,
          templateVersion: version,
          requestId,
          remark,
          schedule:
            mode === "schedule"
              ? schedule.replace("T", " ") + ":00"
              : undefined,
          publishNow: mode === "now",
          showInShop: form.showInShop,
          attributes: form.attributes,
          costPrice: costNum,
          email: form.email.trim() || null,
        });
      if (!product) throw Error("商品详情尚未加载");
      let saved = product;
      if (localDirty) {
        saved = await updateAccount(product.id, {
          ...localPatch,
          version: product.updatedAt,
        });
        setDraft(saved);
        if (xianyuDirty && remoteEditable) {
          toast.success("本地资料已保存");
          if (
            saved.remoteUpdateTime !== product.remoteUpdateTime ||
            saved.snapshotId !== product.snapshotId
          )
            throw Error("远端资料已变化，请核对后再提交");
        }
      }
      if (xianyuDirty && remoteEditable)
        return updateAccount(product.id, {
          ...fields,
          version: saved.updatedAt,
          expectedRemoteUpdateTime: product.remoteUpdateTime,
        });
      return saved;
    },
    onSuccess: (saved, mode) => {
      toast.success(
        mode === "draft"
          ? "草稿已保存"
          : mode === "now" || mode === "schedule"
            ? mode === "schedule"
              ? "定时上架已提交，等待核实"
              : "上架处理中"
            : saved.syncState === "verifying"
              ? "已提交修改，等待闲管家确认"
              : "修改已保存",
      );
      onClose();
    },
    onSettled: () => {
      for (const key of ["accounts", "xianyu", "emails"])
        void queryClient.invalidateQueries({ queryKey: [key] });
    },
    onError: (err) => {
      if (!isEdit) {
        if (err instanceof ApiError && err.detail.code === "TEMPLATE")
          setVersion(undefined);
        if (err instanceof ApiError && err.detail.code === "REJECTED")
          setRequestId(crypto.randomUUID());
        if (
          err instanceof ApiError &&
          ["PUBLICATION_PENDING", "REQUEST_CHANGED"].includes(err.detail.code)
        )
          setBlocked(true);
      }
      validation.report(err);
    },
  });
  const selected = templates.find((t) => t.id === templateId);
  const templateReady =
    selected &&
    selected.version === version &&
    !["invalid", "incomplete"].includes(selected.validity);
  const canCreate =
    creating &&
    !!requestId &&
    templateReady &&
    !!optionsQuery.data?.writeEnabled &&
    !saveMutation.isPending &&
    !imageUploading &&
    !blocked;
  function close() {
    if (saveMutation.isPending || imageUploading) return;
    const dirty = isEdit
      ? localDirty || xianyuDirty
      : JSON.stringify(form) !== JSON.stringify(initial) || remark || schedule;
    if (
      isView ||
      !dirty ||
      window.confirm("放弃未保存的内容？已提交的操作不会取消。")
    )
      onClose();
  }
  function updateAttribute(key: string, value: AccountAttributePrimitive) {
    validation.clear("attributes." + key);
    setForm((prev) => {
      const next = { ...prev.attributes };
      if (value === "" || value === undefined) {
        delete next[key];
      } else {
        next[key] = value;
      }
      return { ...prev, attributes: next };
    });
  }

  const visibleDefinitions: GameAttributeDefinition[] = (
    definitionsQuery.data ?? []
  ).filter(
    (def) =>
      def.enabled ||
      (form.attributes[def.attrKey] !== undefined &&
        form.attributes[def.attrKey] !== ""),
  );

  const shopOptions = (optionsQuery.data?.shops ?? []).map((shop) => {
    const reason = !shop.valid
      ? "（授权失效）"
      : !shop.hasTemplate
        ? "（未配置模板）"
        : "";
    return {
      value: shop.id,
      label: shop.name + reason,
      disabled: !shop.valid,
    };
  });

  const remoteRequired = remoteEditable && xianyuDirty;
  const validation = useManualValidation(
    productErrors(form, {
      create: !isEdit,
      remote: remoteRequired,
      sold: isSold,
      numericKeys: visibleDefinitions
        .filter((def) => def.type === "number")
        .map((def) => def.attrKey),
    }),
    open,
  );
  const canEnableShop = !isDeleted;
  const titleBytes = xianyuByteLength(form.title.trim());
  const descBytes = xianyuByteLength(form.description.trim());

  return (
    <Dialog open={open} onOpenChange={(next) => (!next ? close() : undefined)}>
      <DialogContent className="flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl max-sm:h-dvh max-sm:max-h-dvh max-sm:max-w-none max-sm:rounded-none">
        <DialogHeader className="border-border border-b px-6 py-4">
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle>
              {isView
                ? "商品详情"
                : isEdit
                  ? "编辑闲鱼商品与前台扩展"
                  : "新建闲鱼商品"}
            </DialogTitle>
            {product ? (
              <>
                <Badge variant="outline">{product.shopName}</Badge>
                <XianyuRemoteStatusBadge status={product.remoteStatus} />
                <SyncResultBadge result={product.syncState} />
              </>
            ) : null}
          </div>
          <DialogDescription>
            {isEdit
              ? product
                ? `管家编号 ${product.productId}${product.itemId ? ` · 闲鱼ID ${product.itemId}` : ""}${product.serialNumber ? ` · 序列号 ${product.serialNumber}` : " · 尚未分配序列号"}`
                : "正在加载商品详情…"
              : "商品信息将提交至闲管家，成本和扩展信息仅在本地保存。"}
          </DialogDescription>
        </DialogHeader>

        <div
          ref={validation.root}
          className="flex-1 space-y-5 overflow-y-auto px-6 py-5"
        >
          {validation.alert}
          {blocked && (
            <Alert>
              <AlertDescription>
                请关闭表单，从商品列表的「发布记录」继续原操作。请求号{" "}
                {requestId}
              </AlertDescription>
            </Alert>
          )}
          {isEdit && accountQuery.isLoading ? (
            <div className="space-y-4">
              <Skeleton className="h-32 w-full rounded-lg" />
              <Skeleton className="h-44 w-full rounded-lg" />
            </div>
          ) : isEdit && accountQuery.isError ? (
            <Alert variant="destructive">
              <Icons.alertCircle className="size-4" />
              <AlertDescription>
                {errorMessage(accountQuery.error, "加载商品详情失败")}
              </AlertDescription>
            </Alert>
          ) : (
            <>
              {product?.syncMessage ? (
                <Alert
                  variant={
                    product.syncState === "failed" ? "destructive" : "default"
                  }
                >
                  <Icons.alertCircle className="size-4" />
                  <AlertDescription>{product.syncMessage}</AlertDescription>
                </Alert>
              ) : null}

              {!optionsQuery.data?.writeEnabled && !isView ? (
                <Alert>
                  <Icons.info className="size-4" />
                  <AlertDescription>
                    当前环境未开启闲鱼写入（XIANYU_WRITE_ENABLED）。你仍可自由修改下方「本地扩展」字段，闲鱼公开字段改动将被阻止。
                  </AlertDescription>
                </Alert>
              ) : null}

              {/* SECTION 1: XIANYU SYNC FIELDS */}
              <Card className="shadow-none">
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Icons.store className="size-4" />
                      商品信息
                    </CardTitle>
                    <StatusBadge
                      tone={
                        !isEdit
                          ? "info"
                          : isSold || isDeleted
                            ? "neutral"
                            : xianyuDirty
                              ? "warning"
                              : "neutral"
                      }
                    >
                      {!isEdit
                        ? "提交时写入闲管家"
                        : isSold || isDeleted
                          ? "已终结 · 只读"
                          : xianyuDirty
                            ? "已修改 · 保存将同步至闲鱼"
                            : "未改动 · 不调用闲鱼接口"}
                    </StatusBadge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  {!isEdit && (
                    <>
                      {shopOptions.filter((s) => !s.disabled).length > 1 && (
                        <Choice
                          label="目标店铺"
                          value={form.shopId}
                          options={shopOptions.filter((s) => !s.disabled)}
                          onChange={(shopId) => {
                            selectTemplate(shopId);
                            setForm((prev) => ({ ...prev, shopId }));
                          }}
                        />
                      )}
                      {templates.length > 1 && (
                        <Choice
                          label="商品模板"
                          value={templateId}
                          onChange={(value) =>
                            selectTemplate(form.shopId, value)
                          }
                          options={templates.map((t) => ({
                            value: t.id,
                            label:
                              t.name +
                              (t.isDefault ? " · 默认" : "") +
                              (["invalid", "incomplete"].includes(t.validity)
                                ? " · 不可用"
                                : ""),
                          }))}
                        />
                      )}
                      {(!templateReady || optionsQuery.isError) && (
                        <Alert>
                          <AlertDescription>
                            {!form.shopId
                              ? "请先检查店铺授权和普通商品准入"
                              : selected?.issue || "请配置可用模板或重新加载"}
                            <Link
                              className="underline"
                              target="_blank"
                              href={`/dashboard/xianyu/templates?shopId=${form.shopId}`}
                            >
                              前往配置模板
                            </Link>
                          </AlertDescription>
                        </Alert>
                      )}
                      {!templateReady && (
                        <Button
                          variant="link"
                          size="sm"
                          className="px-0"
                          onClick={async () => {
                            const res = await optionsQuery.refetch();
                            const shopId =
                              res.data?.shops.find(
                                (s) => s.valid && s.id === form.shopId,
                              )?.id ??
                              res.data?.shops.find((s) => s.valid)?.id ??
                              "";
                            setForm((prev) => ({ ...prev, shopId }));
                            const items = res.data?.shops.find(
                              (s) => s.id === shopId,
                            )?.templates;
                            const t =
                              items?.find((t) => t.id === templateId) ??
                              items?.find((t) => t.isDefault);
                            setTemplate(t?.id ?? "");
                            setVersion(t?.version);
                          }}
                        >
                          重新加载模板
                        </Button>
                      )}
                    </>
                  )}
                  <Field>
                    <div className="flex items-center gap-1">
                      <FieldLabel>
                        商品图片（{form.images.length} / 30 张，前 9
                        张用于刊登）
                        {remoteRequired && <RequiredMark />}
                      </FieldLabel>
                      <HelpTooltip label="商品图片">
                        新添加的图片会自动上传到腾讯云 COS。
                      </HelpTooltip>
                    </div>
                    <div
                      tabIndex={-1}
                      role="group"
                      aria-label="商品图片"
                      {...validation.control("images", remoteRequired)}
                      className="rounded-lg aria-invalid:ring-1 aria-invalid:ring-destructive focus-visible:outline-destructive"
                    >
                      <ImageUploader
                        images={form.images}
                        disabled={!remoteEditable}
                        folder="accounts"
                        maxCount={30}
                        onUploadingChange={setImageUploading}
                        onChange={(images) => {
                          validation.clear("images");
                          setForm((prev) => ({ ...prev, images }));
                        }}
                      />
                    </div>
                    {validation.hint("images")}
                  </Field>
                  <Field>
                    <div className="flex items-center justify-between">
                      <FieldLabel>
                        商品标题{remoteRequired && <RequiredMark />}
                      </FieldLabel>
                    </div>
                    <Input
                      aria-label="商品标题"
                      {...validation.control("title", remoteRequired)}
                      value={form.title}
                      disabled={!remoteEditable}
                      placeholder="输入闲鱼商品标题（中文按 2 字符计，最多 60 字符）"
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          title: e.target.value,
                        }))
                      }
                    />
                    <div className="flex items-start justify-between gap-2">
                      <div>{validation.hint("title")}</div>{" "}
                      <span
                        className={`text-xs tabular-nums ${titleBytes > 60 ? "text-destructive font-medium" : "text-muted-foreground"}`}
                      >
                        {titleBytes} / 60 字符
                      </span>
                    </div>
                  </Field>
                  <Field>
                    <div className="flex items-center justify-between">
                      <FieldLabel>
                        商品描述（纯文本）
                        {remoteRequired && <RequiredMark />}
                      </FieldLabel>
                    </div>
                    <Textarea
                      rows={5}
                      aria-label="商品描述"
                      {...validation.control("description", remoteRequired)}
                      value={form.description}
                      disabled={!remoteEditable}
                      placeholder="输入纯文本商品描述（至少 5 个字符，最多 5000 字符，前后台与闲鱼保持一致）"
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          description: e.target.value,
                        }))
                      }
                    />
                    <div className="flex items-start justify-between gap-2">
                      <div>{validation.hint("description")}</div>{" "}
                      <span
                        className={`text-xs tabular-nums ${descBytes > 5000 ? "text-destructive font-medium" : "text-muted-foreground"}`}
                      >
                        {descBytes} / 5000 字符
                      </span>
                    </div>
                  </Field>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field>
                      <FieldLabel>
                        闲鱼售价（元）{remoteRequired && <RequiredMark />}
                      </FieldLabel>
                      <Input
                        type="number"
                        step="0.01"
                        min="0.01"
                        aria-label="闲鱼售价"
                        {...validation.control("price", remoteRequired)}
                        value={form.price}
                        disabled={!remoteEditable}
                        placeholder="0.00"
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            price: e.target.value,
                          }))
                        }
                      />
                      {validation.hint("price")}
                    </Field>
                    <Field>
                      <FormFieldLabel
                        htmlFor={fieldId + "-cost"}
                        label="成本价（元）"
                        help="成本未知时留空。成交后调整商品成本不会覆盖已经记录的成交成本。"
                      />
                      <Input
                        id={fieldId + "-cost"}
                        type="number"
                        step="0.01"
                        min="0"
                        disabled={isView}
                        {...validation.control("costPrice")}
                        value={form.costPrice}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            costPrice: e.target.value,
                          }))
                        }
                      />
                      {validation.hint("costPrice")}
                    </Field>
                  </div>{" "}
                  {product?.xianyuUrl ? (
                    <div className="text-muted-foreground flex items-center justify-between text-xs">
                      <span>最近同步：{formatDate(product.lastSyncedAt)}</span>
                      <a
                        href={product.xianyuUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary inline-flex items-center gap-1 underline underline-offset-2"
                      >
                        打开闲鱼原商品页
                        <Icons.externalLink className="size-3.5" />
                      </a>
                    </div>
                  ) : null}
                </CardContent>
              </Card>

              {/* SECTION 2: LOCAL STOREFRONT & INTERNAL EXTENSIONS */}
              <Card className="shadow-none">
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Icons.adjustments className="size-4" />
                      扩展属性
                    </CardTitle>
                    <Badge variant="outline">仅改本地 · 不推闲鱼</Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  {/* Game Attributes + AI Extract */}
                  <div className="border-border space-y-3 rounded-lg border p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-medium">游戏属性</div>
                        <p className="text-muted-foreground text-xs">
                          用于前台网站按神话/传说数量筛选与详情展示
                        </p>
                      </div>
                      {!isView ? (
                        <div className="flex gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={suggestMutation.isPending}
                            onClick={() => suggestMutation.mutate(true)}
                          >
                            重新提取并覆盖
                          </Button>
                          <LoadingButton
                            type="button"
                            size="sm"
                            variant="outline"
                            loading={suggestMutation.isPending}
                            loadingLabel="识别中…"
                            disabled={
                              !form.title.trim() && !form.description.trim()
                            }
                            onClick={() => suggestMutation.mutate(false)}
                          >
                            <Icons.sparkles className="size-3.5" />
                            智能提取
                          </LoadingButton>
                        </div>
                      ) : null}
                    </div>

                    {visibleDefinitions.length === 0 ? (
                      <p className="text-muted-foreground text-xs">
                        暂无已启用的属性定义，可在「属性定义」页面配置。
                      </p>
                    ) : (
                      <div className="grid gap-3 sm:grid-cols-2">
                        {visibleDefinitions.map((def) => {
                          const currentVal = form.attributes[def.attrKey];
                          const name = "attributes." + def.attrKey;
                          return (
                            <Field key={def.attrKey}>
                              <FieldLabel>
                                {def.label}
                                {def.unit ? `（${def.unit}）` : ""}
                              </FieldLabel>
                              {def.type === "select" ? (
                                <Select
                                  items={[
                                    {
                                      label: "未设置",
                                      value: EMPTY_SELECT_VALUE,
                                    },
                                    ...def.options,
                                  ]}
                                  disabled={isView}
                                  value={
                                    currentVal !== undefined &&
                                    currentVal !== ""
                                      ? String(currentVal)
                                      : EMPTY_SELECT_VALUE
                                  }
                                  onValueChange={(val) =>
                                    updateAttribute(
                                      def.attrKey,
                                      !val || val === EMPTY_SELECT_VALUE
                                        ? ""
                                        : val,
                                    )
                                  }
                                >
                                  <SelectTrigger
                                    aria-label={def.label}
                                    {...validation.control(name)}
                                  >
                                    <SelectValue
                                      placeholder={`选择${def.label}`}
                                    />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value={EMPTY_SELECT_VALUE}>
                                      未设置
                                    </SelectItem>
                                    {def.options.map((opt) => (
                                      <SelectItem
                                        key={opt.value}
                                        value={opt.value}
                                      >
                                        {opt.label}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              ) : (
                                <Input
                                  type="number"
                                  min="0"
                                  step="1"
                                  aria-label={def.label}
                                  {...validation.control(name)}
                                  disabled={isView}
                                  value={
                                    currentVal !== undefined
                                      ? String(currentVal)
                                      : ""
                                  }
                                  placeholder="留空"
                                  onChange={(e) => {
                                    const v = e.target.value.trim();
                                    updateAttribute(
                                      def.attrKey,
                                      v === "" ? "" : Number(v),
                                    );
                                  }}
                                />
                              )}
                              {validation.hint(name)}
                            </Field>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  <div className="font-semibold">内部管理</div>
                  <Field>
                    <FieldLabel>绑定邮箱</FieldLabel>
                    <EmailChoice
                      disabled={isSold || isView}
                      current={product?.email}
                      value={form.email}
                      onChange={(email) => {
                        validation.clear("email");
                        setForm((prev) => ({ ...prev, email }));
                      }}
                    />
                    {validation.hint("email")}
                  </Field>{" "}
                  <Field>
                    <FieldLabel>内部备注</FieldLabel>
                    <Textarea
                      aria-label="内部备注"
                      disabled={isView}
                      value={remark}
                      onChange={(e) => setRemark(e.target.value)}
                    />
                  </Field>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="border-border flex items-center justify-between rounded-lg border p-3">
                      <div className="pr-3">
                        <div className="text-sm font-medium">
                          允许商城展示 ·{" "}
                          {product?.visibleInShop ? "当前可见" : "当前隐藏"}
                        </div>
                        <p className="text-muted-foreground text-xs">
                          {product?.serialNumber
                            ? `序列号 ${product.serialNumber}`
                            : "满足可售条件后自动分配序列号"}
                        </p>
                      </div>
                      <Switch
                        disabled={
                          isView || !canEnableShop || (!isEdit && !creating)
                        }
                        checked={form.showInShop}
                        onCheckedChange={(checked) =>
                          setForm((prev) => ({ ...prev, showInShop: checked }))
                        }
                      />
                    </div>

                    {isEdit ? (
                      <div className="border-border flex items-center justify-between rounded-lg border p-3">
                        <div className="pr-3">
                          <div className="text-sm font-medium">
                            忽略/隐藏杂项
                          </div>
                          <p className="text-muted-foreground text-xs">
                            移入「已忽略」列表且不展示在前台，不影响闲鱼端
                          </p>
                        </div>
                        <Switch
                          disabled={isView}
                          checked={form.ignored}
                          onCheckedChange={(checked) =>
                            setForm((prev) => ({
                              ...prev,
                              ignored: checked,
                            }))
                          }
                        />
                      </div>
                    ) : null}
                  </div>
                  {isSold ? (
                    <Field>
                      <FieldLabel>
                        实际成交价（元）
                        {product?.needsSoldPrice ? (
                          <span className="text-destructive ml-1 text-xs">
                            待补录
                          </span>
                        ) : null}
                      </FieldLabel>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        disabled={isView}
                        aria-label="实际成交价"
                        {...validation.control("soldPrice")}
                        value={form.soldPrice}
                        placeholder="输入实际成交金额"
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            soldPrice: e.target.value,
                          }))
                        }
                      />
                      {validation.hint("soldPrice")}
                    </Field>
                  ) : null}
                  {product && isSold ? (
                    <div className="bg-muted/40 flex flex-wrap gap-4 rounded-lg p-3 text-xs">
                      <span>
                        成本：
                        {product.costKnown === false
                          ? "待补录"
                          : formatPrice(product.costPrice)}
                      </span>
                      <span>
                        成交价：
                        {product.soldPrice !== undefined
                          ? formatPrice(product.soldPrice)
                          : "待补录"}
                      </span>
                      <span>
                        利润：
                        {product.profit !== undefined
                          ? formatPrice(product.profit)
                          : "—"}
                      </span>
                      {product.soldAt ? (
                        <span>售出时间：{formatDate(product.soldAt)}</span>
                      ) : null}
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            </>
          )}

          {!isEdit && timed && (
            <BeijingDateTime
              label="定时上架"
              required
              value={schedule}
              onChange={setSchedule}
            />
          )}
        </div>

        <DialogFooter className="border-border bg-popover mx-0 mb-0 shrink-0 border-t px-6 py-4">
          <Button type="button" variant="outline" onClick={close}>
            {isView ? "关闭" : "取消"}
          </Button>

          {!isView && isEdit && (
            <LoadingButton
              loading={saveMutation.isPending}
              disabled={
                imageUploading ||
                !draft ||
                !(localDirty || (remoteEditable && xianyuDirty))
              }
              onClick={() => {
                if (validation.validate()) saveMutation.mutate("edit");
              }}
            >
              保存修改
            </LoadingButton>
          )}
          {!isEdit && (
            <>
              <Button
                variant="outline"
                disabled={!canCreate}
                onClick={() => {
                  if (validation.validate()) saveMutation.mutate("draft");
                }}
              >
                保存草稿
              </Button>
              <div className="flex">
                <LoadingButton
                  className="rounded-r-none flex-1"
                  loading={saveMutation.isPending}
                  disabled={!canCreate || (timed && !schedule)}
                  onClick={() => {
                    if (validation.validate())
                      saveMutation.mutate(timed ? "schedule" : "now");
                  }}
                >
                  {timed ? "确认定时上架" : "立即上架"}
                </LoadingButton>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        className="rounded-l-none border-l border-white/30"
                        disabled={saveMutation.isPending}
                        aria-label="选择上架方式"
                      />
                    }
                  >
                    <Icons.chevronDown />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent>
                    <DropdownMenuItem onClick={() => setTimed(!timed)}>
                      {timed ? "立即上架" : "定时上架"}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
