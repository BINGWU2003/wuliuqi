"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ACCOUNT_STATUS,
  DEFAULT_GAME_KEY,
  EMAIL_BIND_STATUS,
  XIANYU_REMOTE_STATUS,
  type AccountAttributePrimitive,
  type AccountAttributes,
  type AccountWritableStatus,
  type AdminEmail,
  type GameAttributeDefinition,
} from "@wuliuqi/types";
import { useEffect, useId, useState } from "react";
import { toast } from "sonner";
import { HelpTooltip } from "@/components/help-tooltip";
import { FormFieldLabel } from "@/components/forms/form-field-label";
import { Icons } from "@/components/icons";
import { ImageUploader } from "@/components/image-uploader";
import {
  EmailStatusBadge,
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
  fetchEmails,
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
  status: AccountWritableStatus;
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
  status: ACCOUNT_STATUS.listed,
  showInShop: false,
  ignored: false,
  attributes: {},
  costPrice: "0",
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
  const [form, setForm] = useState<FormState>(INITIAL_STATE);
  const [imageUploading, setImageUploading] = useState(false);
  const [emailKeyword, setEmailKeyword] = useState("");
  const [emailOptions, setEmailOptions] = useState<AdminEmail[]>([]);
  const [searchingEmails, setSearchingEmails] = useState(false);

  const accountQuery = useQuery({
    queryKey: ["accounts", "detail", accountId],
    queryFn: () => fetchAccount(accountId!, DEFAULT_GAME_KEY),
    enabled: open && isEdit,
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

  const product = accountQuery.data;
  const isSold = product?.status === ACCOUNT_STATUS.sold;
  const isDeleted = product?.remoteStatus === XIANYU_REMOTE_STATUS.deleted;
  const remoteEditable = !isView && !isSold && !isDeleted;

  useEffect(() => {
    if (!open) {
      setEmailKeyword("");
      setEmailOptions([]);
      return;
    }
    if (!isEdit) {
      const defaultShop =
        optionsQuery.data?.shops.find((s) => s.valid && s.hasTemplate)?.id ??
        "";
      setForm({ ...INITIAL_STATE, shopId: defaultShop });
      return;
    }
    if (product) {
      setForm({
        shopId: product.shopId,
        title: product.title,
        description: product.description,
        images: product.images,
        price: String(product.price),
        publishNow: product.remoteStatus === XIANYU_REMOTE_STATUS.listed,
        status:
          product.remoteStatus === XIANYU_REMOTE_STATUS.listed
            ? ACCOUNT_STATUS.listed
            : ACCOUNT_STATUS.unlisted,
        showInShop: product.showInShop,
        ignored: product.ignored,
        attributes: product.attributes,
        costPrice: String(product.costPrice),
        soldPrice:
          product.soldPrice !== undefined ? String(product.soldPrice) : "",
        email: product.email || "",
      });
    }
  }, [open, isEdit, product, optionsQuery.data?.shops]);

  const xianyuDirty = (() => {
    if (!isEdit || !product) return true;
    const priceNum = Number(form.price);
    const currentStatus: AccountWritableStatus =
      product.remoteStatus === XIANYU_REMOTE_STATUS.listed
        ? ACCOUNT_STATUS.listed
        : ACCOUNT_STATUS.unlisted;
    return (
      form.title.trim() !== product.title.trim() ||
      form.description.trim() !== product.description.trim() ||
      JSON.stringify(form.images) !== JSON.stringify(product.images) ||
      !form.price.trim() ||
      priceNum !== Number(product.price) ||
      form.status !== currentStatus
    );
  })();

  const suggestMutation = useMutation({
    mutationFn: () =>
      suggestProductAttributes(form.title, form.description, true),
    onSuccess: (res) => {
      const count = Object.keys(res.merged).length;
      if (count === 0) {
        toast.info("未从标题和描述中识别出可填充的游戏属性");
        return;
      }
      for (const key of Object.keys(res.merged))
        validation.clear("attributes." + key);
      setForm((prev) => ({
        ...prev,
        attributes: { ...prev.attributes, ...res.merged },
      }));
      toast.success(`已识别并填充 ${count} 项属性建议，请核对后保存`);
    },
    onError: (err) => toast.error(errorMessage(err, "属性识别失败")),
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const priceNum = Number(form.price);
      const costNum = Number(form.costPrice || "0");

      if (!isEdit) {
        return createAccount({
          shopId: form.shopId,
          title: form.title.trim(),
          description: form.description.trim(),
          images: form.images,
          price: priceNum,
          publishNow: form.publishNow,
          showInShop: form.publishNow && form.showInShop,
          attributes: form.attributes,
          costPrice: costNum,
          email: form.email.trim() || null,
        });
      }

      if (!product) throw new Error("商品详情尚未加载");

      const payload: UpdateProductPayload = {
        showInShop: form.showInShop,
        ignored: form.ignored,
        attributes: form.attributes,
        costPrice: costNum,
        email: form.email.trim() || null,
      };

      if (isSold && form.soldPrice.trim() !== "") {
        payload.soldPrice = Number(form.soldPrice);
      }

      if (xianyuDirty && remoteEditable) {
        payload.title = form.title.trim();
        payload.description = form.description.trim();
        payload.images = form.images;
        payload.price = priceNum;
        payload.status = form.status;
        payload.expectedRemoteUpdateTime = product.remoteUpdateTime;
      }

      return updateAccount(product.id, payload);
    },
    onSuccess: (saved) => {
      toast.success(
        !isEdit
          ? form.publishNow
            ? "已提交闲鱼发布，等待远端确认"
            : "已创建闲管家草稿"
          : xianyuDirty
            ? saved.syncState === "verifying"
              ? "已提交闲鱼更新，正在异步确认生效"
              : "已保存并同步闲鱼"
            : "本地扩展信息已保存",
      );
      void queryClient.invalidateQueries({ queryKey: ["accounts"] });
      void queryClient.invalidateQueries({ queryKey: ["xianyu"] });
      void queryClient.invalidateQueries({ queryKey: ["emails"] });
      onClose();
    },
    onError: (err) => validation.report(err),
  });

  async function handleSearchEmails() {
    setSearchingEmails(true);
    try {
      const res = await fetchEmails({
        game_key: DEFAULT_GAME_KEY,
        keyword: emailKeyword.trim() || undefined,
        bind_status: EMAIL_BIND_STATUS.unbound,
        page: 1,
        limit: 20,
      });
      setEmailOptions(res.list);
    } catch (err) {
      toast.error(errorMessage(err, "查询可用邮箱失败"));
    } finally {
      setSearchingEmails(false);
    }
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
        ? "（缺少发布模板）"
        : "";
    return {
      value: shop.id,
      label: shop.name + reason,
      disabled: !shop.valid || !shop.hasTemplate,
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
  const canEnableShop =
    !form.ignored &&
    !isSold &&
    !isDeleted &&
    (isEdit ? form.status === ACCOUNT_STATUS.listed : form.publishNow);

  const titleBytes = xianyuByteLength(form.title.trim());
  const descBytes = xianyuByteLength(form.description.trim());

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => (!next ? onClose() : undefined)}
    >
      <DialogContent className="flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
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
              : "创建商品后将直接写入所选授权闲鱼店铺（草稿或立即上架），同时可配置前台网站展示扩展字段。"}
          </DialogDescription>
        </DialogHeader>

        <div
          ref={validation.root}
          className="flex-1 space-y-5 overflow-y-auto px-6 py-5"
        >
          {validation.alert}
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
                    当前环境未开启闲鱼写入（XIANYU_WRITE_ENABLED）。你仍可自由修改下方「前台与内部扩展」字段，闲鱼公开字段改动将被阻止。
                  </AlertDescription>
                </Alert>
              ) : null}

              {/* SECTION 1: XIANYU SYNC FIELDS */}
              <Card className="shadow-none">
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Icons.store className="size-4" />
                      闲鱼同步信息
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
                  {!isEdit ? (
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field>
                        <FieldLabel>
                          目标授权店铺
                          <RequiredMark />
                        </FieldLabel>
                        <Select
                          items={shopOptions}
                          value={form.shopId}
                          onValueChange={(value) => {
                            validation.clear("shopId");
                            setForm((prev) => ({
                              ...prev,
                              shopId: value ?? "",
                            }));
                          }}
                        >
                          <SelectTrigger
                            aria-label="目标授权店铺"
                            {...validation.control("shopId", true)}
                          >
                            <SelectValue placeholder="请选择授权闲鱼店铺" />
                          </SelectTrigger>
                          <SelectContent>
                            {shopOptions.map((shop) => (
                              <SelectItem
                                key={shop.value}
                                value={shop.value}
                                disabled={shop.disabled}
                              >
                                {shop.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {validation.hint("shopId")}
                      </Field>

                      <Field>
                        <FieldLabel>创建后动作</FieldLabel>
                        <div className="border-border flex h-9 items-center justify-between rounded-md border px-3">
                          <span className="text-sm">
                            {form.publishNow
                              ? "立即发布上架到闲鱼 App"
                              : "仅保存为闲管家草稿"}
                          </span>
                          <Switch
                            checked={form.publishNow}
                            onCheckedChange={(checked) =>
                              setForm((prev) => ({
                                ...prev,
                                publishNow: checked,
                                showInShop: checked ? prev.showInShop : false,
                              }))
                            }
                          />
                        </div>
                      </Field>
                    </div>
                  ) : null}

                  <div className="grid gap-4 sm:grid-cols-3">
                    <Field className="sm:col-span-2">
                      <div className="flex items-center justify-between">
                        <FieldLabel>
                          商品标题{remoteRequired && <RequiredMark />}
                        </FieldLabel>
                        <span
                          className={`text-xs tabular-nums ${titleBytes > 60 ? "text-destructive font-medium" : "text-muted-foreground"}`}
                        >
                          {titleBytes} / 60 字节
                        </span>
                      </div>
                      <Input
                        aria-label="商品标题"
                        {...validation.control("title", remoteRequired)}
                        value={form.title}
                        disabled={!remoteEditable}
                        placeholder="输入闲鱼商品标题（中文按 2 字节计，最多 60 字节）"
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            title: e.target.value,
                          }))
                        }
                      />
                      {validation.hint("title")}
                    </Field>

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
                  </div>

                  {isEdit && !isSold && !isDeleted ? (
                    <div className="border-border bg-muted/30 flex items-center justify-between rounded-lg border px-3.5 py-2.5">
                      <div>
                        <div className="text-sm font-medium">闲鱼销售状态</div>
                        <p className="text-muted-foreground text-xs">
                          切换将直接向闲管家发送上架或下架请求，下架时前台展示将自动关闭。
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium">
                          {form.status === ACCOUNT_STATUS.listed
                            ? "在售"
                            : "下架"}
                        </span>
                        <Switch
                          disabled={isView}
                          checked={form.status === ACCOUNT_STATUS.listed}
                          onCheckedChange={(checked) =>
                            setForm((prev) => ({
                              ...prev,
                              status: checked
                                ? ACCOUNT_STATUS.listed
                                : ACCOUNT_STATUS.unlisted,
                              showInShop: checked ? prev.showInShop : false,
                            }))
                          }
                        />
                      </div>
                    </div>
                  ) : null}

                  <Field>
                    <div className="flex items-center justify-between">
                      <FieldLabel>
                        商品描述（纯文本，与闲鱼一致）
                        {remoteRequired && <RequiredMark />}
                      </FieldLabel>
                      <span
                        className={`text-xs tabular-nums ${descBytes > 5000 ? "text-destructive font-medium" : "text-muted-foreground"}`}
                      >
                        {descBytes} / 5000 字节
                      </span>
                    </div>
                    <Textarea
                      rows={5}
                      aria-label="商品描述"
                      {...validation.control("description", remoteRequired)}
                      value={form.description}
                      disabled={!remoteEditable}
                      placeholder="输入纯文本商品描述（至少 5 个字符，最多 5000 字节，前后台与闲鱼保持一致）"
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          description: e.target.value,
                        }))
                      }
                    />
                    {validation.hint("description")}
                  </Field>

                  <Field>
                    <div className="flex items-center gap-1">
                      <FieldLabel>
                        商品图片（{form.images.length} / 9 张）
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
                        maxCount={9}
                        onUploadingChange={setImageUploading}
                        onChange={(images) => {
                          validation.clear("images");
                          setForm((prev) => ({ ...prev, images }));
                        }}
                      />
                    </div>
                    {validation.hint("images")}
                  </Field>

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
                      前台网站与内部扩展字段
                    </CardTitle>
                    <Badge variant="outline">仅改本地 · 不推闲鱼</Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="border-border flex items-center justify-between rounded-lg border p-3">
                      <div className="pr-3">
                        <div className="text-sm font-medium">前台网站展示</div>
                        <p className="text-muted-foreground text-xs">
                          {product?.serialNumber
                            ? `序列号 ${product.serialNumber}`
                            : "首次开启时自动分配序列号"}
                        </p>
                      </div>
                      <Switch
                        disabled={isView || !canEnableShop}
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
                              showInShop: checked ? false : prev.showInShop,
                            }))
                          }
                        />
                      </div>
                    ) : null}
                  </div>

                  {/* Game Attributes + AI Extract */}
                  <div className="border-border space-y-3 rounded-lg border p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-medium">
                          前台游戏属性（筛选与高亮标签）
                        </div>
                        <p className="text-muted-foreground text-xs">
                          用于前台网站按神话/传说数量筛选与详情展示
                        </p>
                      </div>
                      {!isView ? (
                        <LoadingButton
                          type="button"
                          size="sm"
                          variant="outline"
                          loading={suggestMutation.isPending}
                          loadingLabel="识别中…"
                          disabled={
                            !form.title.trim() && !form.description.trim()
                          }
                          onClick={() => suggestMutation.mutate()}
                        >
                          <Icons.sparkles className="size-3.5" />
                          规则 + AI 提取属性
                        </LoadingButton>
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

                  {/* Cost, Sold Price & Optional Email */}
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field>
                      <FormFieldLabel
                        htmlFor={fieldId + "-cost"}
                        label="成本价（元）"
                        help="仅用于后台核算利润。"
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
                  </div>

                  <Field>
                    <div className="flex items-center justify-between">
                      <FormFieldLabel
                        htmlFor={fieldId + "-email"}
                        label="绑定邮箱（选填）"
                        help="商品售出后自动解除邮箱绑定。"
                      />
                      {form.email && !isView && !isSold ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-6 px-2 text-xs"
                          onClick={() => {
                            validation.clear("email");
                            setForm((prev) => ({ ...prev, email: "" }));
                          }}
                        >
                          解除绑定
                        </Button>
                      ) : null}
                    </div>
                    <div className="flex gap-2">
                      <Input
                        id={fieldId + "-email"}
                        {...validation.control("email")}
                        value={form.email}
                        disabled={isView || isSold}
                        placeholder="留空不绑定，或输入/下方搜索邮箱池"
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            email: e.target.value,
                          }))
                        }
                      />
                    </div>
                    {validation.hint("email")}
                    {!isView && !isSold ? (
                      <div className="mt-2 space-y-2">
                        <div className="flex gap-2">
                          <Input
                            className="h-8 text-xs"
                            value={emailKeyword}
                            placeholder="搜索空闲邮箱前缀或后缀…"
                            onChange={(e) => setEmailKeyword(e.target.value)}
                          />
                          <LoadingButton
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-8"
                            loading={searchingEmails}
                            onClick={() => void handleSearchEmails()}
                          >
                            查空闲邮箱
                          </LoadingButton>
                        </div>
                        {emailOptions.length > 0 ? (
                          <div className="border-border max-h-32 space-y-1 overflow-y-auto rounded-md border p-2">
                            {emailOptions.map((item) => (
                              <button
                                key={item.id}
                                type="button"
                                className="hover:bg-muted flex w-full items-center justify-between rounded px-2 py-1 text-left text-xs"
                                onClick={() => {
                                  validation.clear("email");
                                  setForm((prev) => ({
                                    ...prev,
                                    email: item.email,
                                  }));
                                }}
                              >
                                <span className="font-mono">{item.email}</span>
                                <EmailStatusBadge status={item.bindStatus} />
                              </button>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </Field>

                  {product && isSold ? (
                    <div className="bg-muted/40 flex flex-wrap gap-4 rounded-lg p-3 text-xs">
                      <span>成本：{formatPrice(product.costPrice)}</span>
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
        </div>

        <DialogFooter className="border-border bg-popover mx-0 mb-0 shrink-0 border-t px-6 py-4">
          <Button type="button" variant="outline" onClick={onClose}>
            {isView ? "关闭" : "取消"}
          </Button>
          {!isView ? (
            <LoadingButton
              type="button"
              loading={saveMutation.isPending}
              loadingLabel={xianyuDirty ? "正在同步闲鱼…" : "保存中…"}
              disabled={
                imageUploading || (isEdit && (!product || accountQuery.isError))
              }
              onClick={() => {
                if (validation.validate()) saveMutation.mutate();
              }}
            >
              {!isEdit
                ? form.publishNow
                  ? "创建并发布到闲鱼"
                  : "创建闲鱼草稿"
                : xianyuDirty
                  ? "保存并同步到闲鱼"
                  : "保存扩展信息"}
            </LoadingButton>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
