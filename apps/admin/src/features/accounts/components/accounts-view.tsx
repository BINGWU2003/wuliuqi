"use client";
import { MirrorDialog, publishNames, saleLabel } from "./mirror-dialog";
import { BeijingDateTime, Choice } from "./product-controls";
import { Field, FieldLabel } from "@/components/ui/field";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { type ColumnDef, Subscribe } from "@tanstack/react-table";
import {
  ACCOUNT_SORT,
  ACCOUNT_STATUS,
  DEFAULT_GAME_KEY,
  XIANYU_REMOTE_STATUS,
  XIANYU_REMOTE_STATUS_LABELS,
  XIANYU_SYNC_STATE,
  type AccountSort,
  type AdminAccount,
  type XianyuSyncState,
} from "@wuliuqi/types";
import { format } from "date-fns";
import Image from "next/image";
import Link from "next/link";
import { parseAsInteger, parseAsString, useQueryStates } from "nuqs";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { DateRange } from "react-day-picker";
import { toast } from "sonner";
import { CellTooltip } from "@/components/cell-tooltip";
import { DataTable } from "@/components/data-table/data-table";
import { DataTableSkeleton } from "@/components/data-table/data-table-skeleton";
import { DataTableViewOptions } from "@/components/data-table/data-table-view-options";
import { Icons } from "@/components/icons";
import PageContainer from "@/components/layout/page-container";
import { AlertModal } from "@/components/modal/alert-modal";
import {
  StatusBadge,
  SyncResultBadge,
  XianyuRemoteStatusBadge,
} from "@/components/status-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DateRangePicker,
  type DateRangePreset,
} from "@/components/ui/date-range-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { SingleFieldForm } from "@/components/forms/single-field-form";
import { Input } from "@/components/ui/input";
import { LoadingButton } from "@/components/ui/loading-button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useDataTable } from "@/hooks/use-data-table";
import {
  bulkUpdateAccounts,
  mirrorRequest,
  deleteAccount,
  fetchAccounts,
  fetchLocalShops,
  sellAccount,
  triggerManualSync,
  updateAccount,
  verifyProduct,
  type BatchEnrichScope,
  type BatchEnrichTarget,
  type BulkLocalOperation,
} from "@/lib/client-api";
import type { DataTableFeatures } from "@/lib/data-table-features";
import { errorMessage } from "@/lib/feedback";
import { formatDate, formatPrice } from "@/lib/format";
import { cn, scrollPageToTop } from "@/lib/utils";
import { PublicationRecovery } from "./publication-recovery";
import { AccountDialog } from "./account-dialog";
import { BatchEnrichDialog } from "./batch-enrich-dialog";

const DATE_PRESET_ITEMS = [
  { value: "all", label: "全部日期" },
  { value: "today", label: "今天" },
  { value: "this_week", label: "本周" },
  { value: "this_month", label: "本月" },
  { value: "last_7_days", label: "近 7 天" },
  { value: "last_30_days", label: "近 30 天" },
] as const;

const SORT_OPTIONS: Array<{ value: AccountSort; label: string }> = [
  { value: ACCOUNT_SORT.latest, label: "最近更新" },
  { value: ACCOUNT_SORT.priceAsc, label: "售价从低到高" },
  { value: ACCOUNT_SORT.priceDesc, label: "售价从高到低" },
];

const SYNC_STATE_OPTIONS = [
  { value: "all", label: "全部同步态" },
  { value: XIANYU_SYNC_STATE.synced, label: "已同步" },
  { value: XIANYU_SYNC_STATE.verifying, label: "确认中" },
  { value: XIANYU_SYNC_STATE.failed, label: "同步异常" },
];

const REMOTE_STATUS_OPTIONS = [
  { value: "all", label: "全部商品状态" },
  {
    value: String(XIANYU_REMOTE_STATUS.listed),
    label: XIANYU_REMOTE_STATUS_LABELS[XIANYU_REMOTE_STATUS.listed]!,
  },
  {
    value: String(XIANYU_REMOTE_STATUS.draft),
    label: XIANYU_REMOTE_STATUS_LABELS[XIANYU_REMOTE_STATUS.draft]!,
  },
  {
    value: String(XIANYU_REMOTE_STATUS.unlisted),
    label: XIANYU_REMOTE_STATUS_LABELS[XIANYU_REMOTE_STATUS.unlisted]!,
  },
  {
    value: String(XIANYU_REMOTE_STATUS.sold),
    label: XIANYU_REMOTE_STATUS_LABELS[XIANYU_REMOTE_STATUS.sold]!,
  },
  {
    value: String(XIANYU_REMOTE_STATUS.soldOut),
    label: XIANYU_REMOTE_STATUS_LABELS[XIANYU_REMOTE_STATUS.soldOut]!,
  },
  {
    value: String(XIANYU_REMOTE_STATUS.autoUnlisted),
    label: XIANYU_REMOTE_STATUS_LABELS[XIANYU_REMOTE_STATUS.autoUnlisted]!,
  },
  {
    value: String(XIANYU_REMOTE_STATUS.deleted),
    label: XIANYU_REMOTE_STATUS_LABELS[XIANYU_REMOTE_STATUS.deleted]!,
  },
];

const EXTRA_FILTERS = [
  {
    key: "publish",
    label: "发布状态",
    options: [
      { value: "all", label: "全部发布状态" },
      ...Object.entries(publishNames).map(([value, label]) => ({
        value,
        label,
      })),
    ],
  },
  {
    key: "review",
    label: "是否待核实",
    options: [
      { value: "all", label: "全部" },
      { value: "true", label: "待核实" },
      { value: "false", label: "无待核实" },
    ],
  },
  {
    key: "visible",
    label: "商城可见性",
    options: [
      { value: "all", label: "全部" },
      { value: "true", label: "商城可见" },
      { value: "false", label: "商城隐藏" },
    ],
  },
] as const;
const SHOW_IN_SHOP_OPTIONS = [
  { value: "all", label: "全部展示意愿" },
  { value: "true", label: "允许展示" },
  { value: "false", label: "主动隐藏" },
];

const SOLD_OPTIONS = [
  { value: "all", label: "全部成交状态" },
  { value: "false", label: "未确认成交" },
  { value: "true", label: "已成交" },
];

const IGNORED_OPTIONS = [
  { value: "false", label: "未忽略" },
  { value: "true", label: "已忽略" },
  { value: "all", label: "全部（含忽略）" },
];

function parseDateValue(value: string): Date | undefined {
  if (!value) return undefined;
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return undefined;
  return new Date(year, month - 1, day);
}

function getDateRangeBounds(range: string, fromStr: string, toStr: string) {
  if (range === "all") return {};
  const now = new Date();
  let from: Date | undefined;
  let to: Date | undefined;

  if (range === "custom") {
    from = parseDateValue(fromStr);
    to = parseDateValue(toStr);
    if (from) from.setHours(0, 0, 0, 0);
    if (to) to.setHours(23, 59, 59, 999);
  } else {
    from = new Date(now);
    to = new Date(now);
    from.setHours(0, 0, 0, 0);
    to.setHours(23, 59, 59, 999);
    if (range === "this_week") {
      from.setDate(from.getDate() - ((from.getDay() + 6) % 7));
    } else if (range === "this_month") {
      from.setDate(1);
    } else if (range === "last_7_days") {
      from.setDate(from.getDate() - 6);
    } else if (range === "last_30_days") {
      from.setDate(from.getDate() - 29);
    }
  }
  return {
    updated_from: from?.toISOString(),
    updated_to: to?.toISOString(),
  };
}

export function AccountsView() {
  const queryClient = useQueryClient();
  const [params, setParams] = useQueryStates(
    {
      remoteStatus: parseAsString.withDefault("all"),
      showInShop: parseAsString.withDefault("all"),
      sold: parseAsString.withDefault("all"),
      ignored: parseAsString.withDefault("all"),
      publish: parseAsString.withDefault("all"),
      review: parseAsString.withDefault("all"),
      visible: parseAsString.withDefault("all"),
      shopId: parseAsString.withDefault("all"),
      syncState: parseAsString.withDefault("all"),
      keyword: parseAsString.withDefault(""),
      sort: parseAsString.withDefault(ACCOUNT_SORT.latest),
      range: parseAsString.withDefault("all"),
      from: parseAsString.withDefault(""),
      to: parseAsString.withDefault(""),
      page: parseAsInteger.withDefault(1),
      limit: parseAsInteger.withDefault(20),
    },
    { shallow: true },
  );

  const [keywordInput, setKeywordInput] = useState(params.keyword);

  useEffect(() => {
    const trimmed = keywordInput.trim();
    if (trimmed === params.keyword) return;
    const timer = window.setTimeout(() => {
      void setParams({ keyword: trimmed, page: 1 });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [keywordInput, params.keyword, setParams]);
  const [dialogState, setDialogState] = useState<{
    open: boolean;
    accountId?: number;
    mode: "edit" | "view";
  }>({ open: false, mode: "edit" });
  const [priceTarget, setPriceTarget] = useState<AdminAccount | null>(null);
  const [mirror, setMirror] = useState<AdminAccount[]>([]);
  const [soldAt, setSoldAt] = useState("");
  const [saleSource, setSaleSource] = useState("");
  const [sellTarget, setSellTarget] = useState<AdminAccount | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminAccount | null>(null);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [batchEnrichState, setBatchEnrichState] = useState<{
    open: boolean;
    scope: BatchEnrichScope | "selected";
    autoShowInShop: boolean;
    selectedItems: BatchEnrichTarget[];
  }>({
    open: false,
    scope: "pending_shop",
    autoShowInShop: true,
    selectedItems: [],
  });

  const dateBounds = useMemo(
    () => getDateRangeBounds(params.range, params.from, params.to),
    [params.range, params.from, params.to],
  );

  const queryInput = useMemo(
    () => ({
      game_key: DEFAULT_GAME_KEY,
      publish_status:
        params.publish === "all" ? undefined : Number(params.publish),
      visible: params.visible === "all" ? undefined : params.visible === "true",
      review: params.review === "all" ? undefined : params.review === "true",
      product_status:
        params.remoteStatus === "all" ? undefined : Number(params.remoteStatus),
      show_in_shop:
        params.showInShop === "true" || params.showInShop === "false"
          ? (params.showInShop as "true" | "false")
          : undefined,
      sold:
        params.sold === "true" || params.sold === "false"
          ? (params.sold as "true" | "false")
          : undefined,
      ignored: (params.ignored === "true" || params.ignored === "all"
        ? params.ignored
        : "false") as "all" | "true" | "false",
      shop_id: params.shopId === "all" ? undefined : params.shopId,
      sync_state:
        params.syncState === "all"
          ? undefined
          : (params.syncState as XianyuSyncState),
      keyword: params.keyword || undefined,
      sort: params.sort as AccountSort,
      page: params.page,
      limit: params.limit,
      ...dateBounds,
    }),
    [
      params.remoteStatus,
      params.visible,
      params.review,
      params.publish,
      params.showInShop,
      params.sold,
      params.ignored,
      params.shopId,
      params.syncState,
      params.keyword,
      params.sort,
      params.page,
      params.limit,
      dateBounds,
    ],
  );

  const accountsQuery = useQuery({
    queryKey: ["accounts", "list", queryInput],
    queryFn: () => fetchAccounts(queryInput),
    placeholderData: keepPreviousData,
  });

  const shopsQuery = useQuery({
    queryKey: ["xianyu", "shops"],
    queryFn: fetchLocalShops,
    staleTime: 60_000,
  });

  function refreshAll() {
    void queryClient.invalidateQueries({ queryKey: ["accounts"] });
    void queryClient.invalidateQueries({ queryKey: ["xianyu"] });
  }

  const syncMutation = useMutation({
    mutationFn: (mode: "incremental" | "full") => triggerManualSync(mode),
    onSuccess: (_res, mode) => {
      toast.success(mode === "full" ? "已触发全量同步核对" : "已触发增量同步");
      refreshAll();
    },
    onError: (err) => toast.error(errorMessage(err, "触发同步失败")),
  });

  const toggleShopMutation = useMutation({
    mutationFn: ({ id, showInShop }: { id: number; showInShop: boolean }) =>
      updateAccount(id, { showInShop }),
    onSuccess: (saved) => {
      toast.success(
        saved.showInShop && !saved.visibleInShop
          ? "已允许展示，暂未满足可售条件"
          : saved.visibleInShop
            ? `已上架前台网站（序列号 ${saved.serialNumber ?? saved.id}）`
            : "已从前台网站隐藏",
      );
      refreshAll();
    },
    onError: (err) => toast.error(errorMessage(err, "切换前台展示失败")),
  });

  const toggleIgnoreMutation = useMutation({
    mutationFn: ({ id, ignored }: { id: number; ignored: boolean }) =>
      updateAccount(id, { ignored }),
    onSuccess: (saved) => {
      toast.success(saved.ignored ? "已移入忽略列表" : "已恢复到正常商品列表");
      refreshAll();
    },
    onError: (err) => toast.error(errorMessage(err, "操作失败")),
  });

  const [timing, setTiming] = useState<AdminAccount | null>(null),
    [publishTime, setPublishTime] = useState("");
  const statusMutation = useMutation({
    mutationFn: ({
      item,
      status,
      schedule,
    }: {
      item: AdminAccount;
      status: 1 | 2;
      schedule?: string;
    }) =>
      status === ACCOUNT_STATUS.listed && item.stock === 0
        ? mirrorRequest<AdminAccount>({
            action: "restock",
            id: item.id,
            version: item.updatedAt,
            schedule,
          })
        : updateAccount(item.id, {
            status,
            schedule,
            version: item.updatedAt,
            expectedRemoteUpdateTime: item.remoteUpdateTime,
          }),
    onSuccess: (_saved, { status }) => {
      setTiming(null);
      setPublishTime("");
      toast.success(
        status === ACCOUNT_STATUS.listed
          ? "已提交闲鱼上架，等待异步确认"
          : "已提交闲鱼下架，前台已自动隐藏",
      );
      refreshAll();
    },
    onError: (err) => {
      refreshAll();
      toast.error(errorMessage(err, "变更商品状态失败"));
    },
  });

  const quickPriceMutation = useMutation({
    mutationFn: ({ item, price }: { item: AdminAccount; price: number }) =>
      updateAccount(item.id, {
        price,
        version: item.updatedAt,
        expectedRemoteUpdateTime: item.remoteUpdateTime,
      }),
    onSuccess: () => {
      toast.success("已提交闲鱼改价，正在确认生效");
      setPriceTarget(null);
      refreshAll();
    },
  });

  const sellMutation = useMutation({
    mutationFn: (input: {
      id: number;
      soldPrice: number;
      saleSource: "wechat" | "xianyu" | "other";
      soldAt: string;
      remark?: string;
    }) =>
      sellAccount(input.id, input.soldPrice, {
        version: sellTarget?.updatedAt,
        soldAt: input.soldAt,
        saleSource: input.saleSource,
        remark: input.remark,
      }),
    onError: (err) => toast.error(errorMessage(err, "记录成交失败")),
    onSuccess: (saved) => {
      toast.success(
        saved.syncState === "failed"
          ? "已记录售出，但闲鱼下架需人工核对"
          : "已记录成交，远端状态以核实结果为准",
      );
      setSellTarget(null);
      refreshAll();
    },
  });

  const verifyMutation = useMutation({
    mutationFn: (id: number) => verifyProduct(id),
    onSuccess: () => {
      toast.success("已从闲鱼拉取最新状态");
      refreshAll();
    },
    onError: (err) => toast.error(errorMessage(err, "核对远端状态失败")),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteAccount(id),
    onSuccess: () => {
      toast.success("已申请删除远端草稿，等待核实，本地记录保留");
      setDeleteTarget(null);
      refreshAll();
    },
    onError: (err) => toast.error(errorMessage(err, "删除失败")),
  });

  const bulkMutation = useMutation({
    mutationFn: ({
      accountIds,
      operation,
    }: {
      accountIds: number[];
      operation: BulkLocalOperation;
    }) => bulkUpdateAccounts(accountIds, operation),
    onSuccess: (res, { operation }) => {
      const labels: Record<BulkLocalOperation, string> = {
        show_in_shop: "已批量开启前台展示",
        hide_from_shop: "已批量从前台隐藏",
        ignore: "已批量移入忽略列表",
        unignore: "已批量取消忽略",
      };
      toast.success(
        `${labels[operation]}（更新 ${res.updatedCount} 件${res.skippedCount > 0 ? `，跳过 ${res.skippedCount} 件` : ""}）`,
      );
      table.resetRowSelection();
      refreshAll();
      void queryClient.invalidateQueries({ queryKey: ["statistics"] });
    },
    onError: (err) => toast.error(errorMessage(err, "批量操作失败")),
  });

  const rows = useMemo(
    () => accountsQuery.data?.list ?? [],
    [accountsQuery.data?.list],
  );
  const total = accountsQuery.data?.pagination.total ?? 0;
  const pageCount = Math.max(1, accountsQuery.data?.pagination.totalPages ?? 1);

  const shopOptions = useMemo(
    () => [
      { value: "all", label: "全部店铺" },
      ...(shopsQuery.data?.shops ?? []).map((s) => ({
        value: s.id,
        label: s.name,
      })),
    ],
    [shopsQuery.data?.shops],
  );

  const renderActions = useCallback(
    (item: AdminAccount) => {
      const isSold = !!item.saleId;
      const isDeleted = item.remoteStatus === XIANYU_REMOTE_STATUS.deleted;
      const isListed = item.remoteStatus === XIANYU_REMOTE_STATUS.listed;
      return (
        <div className="flex items-center justify-end gap-1 sm:gap-3">
          <Button
            variant="ghost"
            type="button"
            className="h-auto p-0 hover:bg-transparent dark:hover:bg-transparent text-primary hover:text-primary/80 inline-flex cursor-pointer items-center gap-1 max-sm:min-h-11 max-sm:px-2 text-xs font-medium whitespace-nowrap transition-colors outline-none focus-visible:underline"
            onClick={() =>
              setDialogState({
                open: true,
                accountId: item.id,
                mode: "edit",
              })
            }
          >
            <Icons.edit className="size-3.5" />
            编辑
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label="更多操作"
              className="text-muted-foreground hover:text-foreground inline-flex cursor-pointer items-center gap-1 max-sm:min-h-11 max-sm:px-2 text-xs font-medium whitespace-nowrap transition-colors outline-none focus-visible:underline"
            >
              <Icons.moreHorizontal className="size-3.5" />
              更多
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {!isDeleted &&
              (!isSold || isListed) &&
              (isListed || [21, 23, 31, 36].includes(item.remoteStatus)) ? (
                <DropdownMenuItem
                  onClick={() =>
                    !isListed && item.stock === 0
                      ? setTiming(item)
                      : statusMutation.mutate({
                          item,
                          status: isListed
                            ? ACCOUNT_STATUS.unlisted
                            : ACCOUNT_STATUS.listed,
                        })
                  }
                >
                  {isListed ? (
                    <>
                      <Icons.eyeOff className="mr-2 size-4" />
                      下架闲鱼商品
                    </>
                  ) : (
                    <>
                      <Icons.eye className="mr-2 size-4" />
                      上架到闲鱼
                    </>
                  )}
                </DropdownMenuItem>
              ) : null}

              <DropdownMenuItem onClick={() => setMirror([item])}>
                核对差异、库存与成交
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => verifyMutation.mutate(item.id)}>
                <Icons.refresh className="mr-2 size-4" />
                立即核对商品状态
              </DropdownMenuItem>

              {!isDeleted || isSold || item.review === "history" ? (
                <DropdownMenuItem
                  onClick={() => {
                    setSoldAt(
                      item.soldAt
                        ? new Date(Date.parse(item.soldAt) + 28800000)
                            .toISOString()
                            .slice(0, 16)
                        : "",
                    );
                    setSaleSource(
                      item.saleSource === "unknown"
                        ? ""
                        : (item.saleSource ?? ""),
                    );
                    setSellTarget(item);
                  }}
                >
                  <Icons.currencyYen className="mr-2 size-4" />
                  {isSold ? "补录/修改成交信息" : "确认成交"}
                </DropdownMenuItem>
              ) : null}

              {!isSold && [21, 23, 31, 36].includes(item.remoteStatus) && (
                <DropdownMenuItem
                  onClick={() => {
                    setPublishTime(" ");
                    setTiming(item);
                  }}
                >
                  定时上架
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                onClick={() =>
                  window.location.assign(
                    `/dashboard/xianyu/templates?shopId=${item.shopId}&productId=${item.productId}`,
                  )
                }
              >
                <Icons.store className="mr-2 size-4" />
                提取为商品模板
              </DropdownMenuItem>

              {item.xianyuUrl ? (
                <DropdownMenuItem
                  onClick={() =>
                    window.open(item.xianyuUrl, "_blank", "noopener")
                  }
                >
                  <Icons.externalLink className="mr-2 size-4" />
                  查看闲鱼原页面
                </DropdownMenuItem>
              ) : null}

              <DropdownMenuSeparator />

              <DropdownMenuItem
                render={
                  <Link
                    href={`/dashboard/xianyu/operations?accountId=${item.id}`}
                  />
                }
              >
                <Icons.history className="mr-2 size-4" />
                同步与变更历史
              </DropdownMenuItem>

              <DropdownMenuItem
                onClick={() =>
                  toggleIgnoreMutation.mutate({
                    id: item.id,
                    ignored: !item.ignored,
                  })
                }
              >
                <Icons.ban className="mr-2 size-4" />
                {item.ignored ? "取消忽略" : "忽略此商品（隐藏）"}
              </DropdownMenuItem>

              {item.canDeleteRemote ? (
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  onClick={() => setDeleteTarget(item)}
                >
                  <Icons.trash className="mr-2 size-4" />
                  删除闲鱼草稿
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      );
    },
    [statusMutation, toggleIgnoreMutation, verifyMutation],
  );

  const columns = useMemo<ColumnDef<DataTableFeatures, AdminAccount>[]>(
    () => [
      {
        id: "select",
        size: 40,
        enableSorting: false,
        enableHiding: false,
        header: ({ table: t }) => (
          <Subscribe source={t.atoms.rowSelection}>
            {() => {
              const allSelected = t.getIsAllPageRowsSelected();
              const someSelected = t.getIsSomePageRowsSelected();
              return (
                <div className="flex items-center justify-center">
                  <Checkbox
                    aria-label="全选当前页"
                    checked={allSelected}
                    indeterminate={someSelected && !allSelected}
                    onCheckedChange={(checked) =>
                      t.toggleAllPageRowsSelected(Boolean(checked))
                    }
                  />
                </div>
              );
            }}
          </Subscribe>
        ),
        cell: ({ row }) => (
          <div className="flex items-center justify-center">
            <Subscribe
              source={row.table.atoms.rowSelection}
              selector={(selection) => selection[row.id] === true}
            >
              {(selected) => (
                <Checkbox
                  aria-label={`选择 ${row.original.title}`}
                  checked={selected}
                  onCheckedChange={(checked) => row.toggleSelected(checked)}
                />
              )}
            </Subscribe>
          </div>
        ),
      },
      {
        id: "product",
        header: "闲鱼商品",
        size: 300,
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => {
          const item = row.original;
          const cover = item.images[0];
          return (
            <div className="flex items-start gap-3">
              <div className="bg-muted relative size-12 shrink-0 overflow-hidden rounded-md border">
                {cover ? (
                  <Image
                    src={cover}
                    alt={item.title}
                    fill
                    sizes="48px"
                    unoptimized
                    className="object-cover"
                  />
                ) : (
                  <div className="text-muted-foreground flex size-full items-center justify-center">
                    <Icons.media className="size-4" />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <Button
                  variant="ghost"
                  type="button"
                  className="h-auto p-0 hover:bg-transparent dark:hover:bg-transparent hover:text-primary line-clamp-1 text-left text-sm font-medium"
                  onClick={() =>
                    setDialogState({
                      open: true,
                      accountId: item.id,
                      mode: "edit",
                    })
                  }
                >
                  {item.title}
                </Button>
                <div className="text-muted-foreground flex flex-wrap items-center gap-1.5 text-xs">
                  <Badge variant="outline" className="h-5 px-1.5 text-[11px]">
                    {item.shopName}
                  </Badge>
                  {item.serialNumber ? (
                    <span className="font-mono">{item.serialNumber}</span>
                  ) : (
                    <span>未分配序列号</span>
                  )}
                  <span className="font-mono opacity-75">
                    #{item.productId}
                  </span>
                </div>
              </div>
            </div>
          );
        },
      },
      {
        id: "remoteStatus",
        accessorKey: "remoteStatus",
        header: "商品状态",
        size: 108,
        enableSorting: false,
        meta: { label: "商品状态" },
        cell: ({ row }) => (
          <span
            tabIndex={0}
            title={`product_status = ${row.original.remoteStatus} · publish_status = ${row.original.publishStatus ?? "未知"} · 核对 ${formatDate(row.original.lastSyncedAt)}`}
          >
            <XianyuRemoteStatusBadge status={row.original.remoteStatus} />
          </span>
        ),
      },
      {
        id: "publishStatus",
        header: "发布状态",
        size: 106,
        meta: { label: "发布状态" },
        cell: ({ row }) =>
          publishNames[String(row.original.publishStatus)] ??
          "待核实 " + (row.original.publishStatus ?? ""),
      },
      {
        id: "saleId",
        header: "成交与核实",
        size: 164,
        meta: { label: "成交与核实" },
        cell: ({ row }) => (
          <Button
            type="button"
            variant="link"
            className="h-auto px-0 text-xs"
            onClick={() => setMirror([row.original])}
          >
            {saleLabel(row.original)}
          </Button>
        ),
      },
      {
        id: "syncState",
        accessorKey: "syncState",
        header: "同步状态",
        size: 116,
        enableSorting: false,
        meta: { label: "同步状态" },
        cell: ({ row }) => {
          const item = row.original;
          const isSynced = item.syncState === XIANYU_SYNC_STATE.synced;
          return (
            <div className="space-y-1">
              {isSynced ? (
                <SyncResultBadge result={item.syncState} />
              ) : (
                <Link href={`/dashboard/xianyu/sync?account=${item.productId}`}>
                  <SyncResultBadge result={item.syncState} />
                </Link>
              )}
              {item.syncMessage ? (
                <CellTooltip
                  text={item.syncMessage}
                  className="text-destructive max-w-28 text-[11px]"
                />
              ) : null}
            </div>
          );
        },
      },
      {
        id: "showInShop",
        accessorKey: "showInShop",
        header: "前台展示",
        size: 104,
        enableSorting: false,
        meta: { label: "前台展示" },
        cell: ({ row }) => {
          const item = row.original;
          const toggleable = item.remoteStatus !== -1;
          return (
            <div className="flex items-center gap-2">
              <Switch
                checked={item.showInShop}
                disabled={!toggleable || toggleShopMutation.isPending}
                onCheckedChange={(checked) =>
                  toggleShopMutation.mutate({
                    id: item.id,
                    showInShop: checked,
                  })
                }
              />
              <span className="text-muted-foreground text-xs">
                {item.visibleInShop
                  ? "已展示"
                  : item.showInShop
                    ? (item.hiddenReason ?? "暂不可售")
                    : "隐藏"}
              </span>
            </div>
          );
        },
      },
      {
        id: "price",
        accessorKey: "price",
        header: "售价",
        size: 120,
        enableSorting: false,
        meta: { label: "售价" },
        cell: ({ row }) => {
          const item = row.original;
          const canQuickPrice =
            !item.saleId &&
            !item.protection &&
            item.specType === 1 &&
            item.itemBizType === 2 &&
            ![33, -1].includes(item.remoteStatus);
          return (
            <div className="space-y-0.5 text-xs">
              <div className="flex items-center gap-1">
                <span className="font-mono text-sm font-semibold tabular-nums">
                  {formatPrice(item.price)}
                </span>
                {canQuickPrice ? (
                  <Button
                    variant="ghost"
                    type="button"
                    className="h-auto p-0 hover:bg-transparent dark:hover:bg-transparent text-muted-foreground hover:text-primary inline-flex cursor-pointer items-center transition-colors outline-none focus-visible:text-primary"
                    title="快捷改价"
                    aria-label="快捷改价"
                    onClick={() => {
                      setPriceTarget(item);
                    }}
                  >
                    <Icons.edit className="size-3.5" />
                  </Button>
                ) : null}
              </div>
              {item.costKnown !== false ? (
                <div className="text-muted-foreground font-mono text-[11px] tabular-nums">
                  成本 {formatPrice(item.costPrice)}
                </div>
              ) : null}
            </div>
          );
        },
      },
      {
        id: "sold",
        accessorKey: "soldPrice",
        header: "成交",
        size: 132,
        enableSorting: false,
        meta: { label: "成交" },
        cell: ({ row }) => {
          const item = row.original;
          if (item.needsSoldPrice) {
            return (
              <Button
                variant="ghost"
                type="button"
                className="h-auto p-0 hover:bg-transparent dark:hover:bg-transparent text-destructive text-xs font-medium underline underline-offset-2"
                onClick={() => {
                  setSoldAt(
                    item.soldAt
                      ? new Date(Date.parse(item.soldAt) + 28800000)
                          .toISOString()
                          .slice(0, 16)
                      : "",
                  );
                  setSaleSource(
                    item.saleSource === "unknown"
                      ? ""
                      : (item.saleSource ?? ""),
                  );
                  setSellTarget(item);
                }}
              >
                待补成交价
              </Button>
            );
          }
          if (item.soldPrice !== undefined) {
            return (
              <div className="space-y-0.5 text-xs">
                <div className="font-mono text-sm font-medium tabular-nums">
                  {formatPrice(item.soldPrice)}
                </div>
                {item.profit !== undefined ? (
                  <div className="text-muted-foreground font-mono text-[11px] tabular-nums">
                    毛利 {formatPrice(item.profit)}
                  </div>
                ) : null}
              </div>
            );
          }
          return <span className="text-muted-foreground text-xs">—</span>;
        },
      },
      {
        id: "attributes",
        accessorKey: "attributeValues",
        header: "扩展属性",
        size: 180,
        enableSorting: false,
        meta: { label: "扩展属性" },
        cell: ({ row }) => {
          const item = row.original;
          if (item.attributeValues.length === 0) {
            return <span className="text-muted-foreground text-xs">未填</span>;
          }
          const extraCount = item.attributeValues.length - 3;
          return (
            <div className="flex flex-wrap gap-1">
              {item.attributeValues.slice(0, 3).map((attr) => (
                <Badge
                  key={attr.key}
                  variant="secondary"
                  className="h-5 px-1.5 text-[11px] font-normal"
                >
                  {attr.label}: {attr.displayValue}
                </Badge>
              ))}
              {extraCount > 0 ? (
                <Badge
                  variant="outline"
                  className="h-5 px-1.5 text-[11px] font-normal"
                >
                  +{extraCount}
                </Badge>
              ) : null}
            </div>
          );
        },
      },
      {
        id: "email",
        accessorKey: "email",
        header: "邮箱",
        size: 176,
        enableSorting: false,
        meta: { label: "邮箱" },
        cell: ({ row }) => {
          const email = row.original.email;
          if (!email) {
            return <span className="text-muted-foreground text-xs">—</span>;
          }
          return (
            <CellTooltip
              text={email}
              className="text-muted-foreground max-w-40 font-mono text-xs"
            />
          );
        },
      },
      {
        id: "updatedAt",
        accessorKey: "updatedAt",
        header: "更新时间",
        size: 132,
        enableSorting: false,
        meta: { label: "更新时间" },
        cell: ({ row }) => (
          <span className="text-muted-foreground font-mono text-xs tabular-nums">
            {formatDate(row.original.updatedAt)}
          </span>
        ),
      },
      {
        id: "actions",
        header: () => <div className="text-right">操作</div>,
        size: 132,
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => renderActions(row.original),
      },
    ],
    [renderActions, toggleShopMutation],
  );

  const { table } = useDataTable({
    data: rows,
    columns,
    pageCount,
    shallow: true,
    queryKeys: { page: "page", perPage: "limit" },
    initialState: {
      pagination: { pageIndex: params.page - 1, pageSize: params.limit },
      columnPinning: { start: [], end: ["actions"] },
    },
    getRowId: (row) => String(row.id),
  });

  const dateRange = useMemo<DateRange | undefined>(() => {
    if (params.range !== "custom") return undefined;
    const from = parseDateValue(params.from);
    const to = parseDateValue(params.to);
    return from || to ? { from, to } : undefined;
  }, [params.range, params.from, params.to]);

  const moreFilterCount =
    Number(params.publish !== "all") +
    Number(params.visible !== "all") +
    Number(params.review !== "all") +
    Number(params.sold !== "all") +
    Number(params.ignored !== "all") +
    Number(params.syncState !== "all") +
    Number(params.range !== "all");

  const activeFilterChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; onRemove: () => void }> =
      [];
    for (const { key, label, options } of EXTRA_FILTERS) {
      if (params[key] !== "all")
        chips.push({
          key,
          label:
            label +
            " · " +
            (options.find((o) => o.value === params[key])?.label ??
              params[key]),
          onRemove: () => void setParams({ [key]: "all", page: 1 }),
        });
    }
    if (params.remoteStatus !== "all") {
      const label =
        REMOTE_STATUS_OPTIONS.find((o) => o.value === params.remoteStatus)
          ?.label ?? params.remoteStatus;
      chips.push({
        key: "remoteStatus",
        label: `闲鱼: ${label}`,
        onRemove: () => void setParams({ remoteStatus: "all", page: 1 }),
      });
    }
    if (params.showInShop !== "all") {
      const label =
        SHOW_IN_SHOP_OPTIONS.find((o) => o.value === params.showInShop)
          ?.label ?? params.showInShop;
      chips.push({
        key: "showInShop",
        label,
        onRemove: () => void setParams({ showInShop: "all", page: 1 }),
      });
    }
    if (params.shopId !== "all") {
      const label =
        shopOptions.find((o) => o.value === params.shopId)?.label ??
        params.shopId;
      chips.push({
        key: "shopId",
        label: `店铺: ${label}`,
        onRemove: () => void setParams({ shopId: "all", page: 1 }),
      });
    }
    if (params.sold !== "all") {
      const label =
        SOLD_OPTIONS.find((o) => o.value === params.sold)?.label ?? params.sold;
      chips.push({
        key: "sold",
        label,
        onRemove: () => void setParams({ sold: "all", page: 1 }),
      });
    }
    if (params.ignored !== "all") {
      const label =
        IGNORED_OPTIONS.find((o) => o.value === params.ignored)?.label ??
        params.ignored;
      chips.push({
        key: "ignored",
        label,
        onRemove: () => void setParams({ ignored: "all", page: 1 }),
      });
    }
    if (params.syncState !== "all") {
      const label =
        SYNC_STATE_OPTIONS.find((o) => o.value === params.syncState)?.label ??
        params.syncState;
      chips.push({
        key: "syncState",
        label,
        onRemove: () => void setParams({ syncState: "all", page: 1 }),
      });
    }
    if (params.range !== "all") {
      const preset = DATE_PRESET_ITEMS.find((p) => p.value === params.range);
      const label = preset
        ? preset.label
        : params.from || params.to
          ? `${params.from || "…"} ~ ${params.to || "…"}`
          : "自定义日期";
      chips.push({
        key: "range",
        label: `日期: ${label}`,
        onRemove: () =>
          void setParams({ range: "all", from: "", to: "", page: 1 }),
      });
    }
    if (params.sort !== ACCOUNT_SORT.latest) {
      const label =
        SORT_OPTIONS.find((o) => o.value === params.sort)?.label ?? params.sort;
      chips.push({
        key: "sort",
        label,
        onRemove: () => void setParams({ sort: ACCOUNT_SORT.latest, page: 1 }),
      });
    }
    return chips;
  }, [params, shopOptions, setParams]);
  const hasFilters = Boolean(
    params.remoteStatus !== "all" ||
    params.review !== "all" ||
    params.visible !== "all" ||
    params.publish !== "all" ||
    params.showInShop !== "all" ||
    moreFilterCount > 0 ||
    params.keyword ||
    params.shopId !== "all",
  );

  function handleResetMoreFilters() {
    void setParams({
      sold: "all",
      publish: "all",
      visible: "all",
      review: "all",
      ignored: "all",
      syncState: "all",
      range: "all",
      from: "",
      to: "",
      page: 1,
    });
  }

  function handleResetFilters() {
    setKeywordInput("");
    void setParams({
      remoteStatus: "all",
      showInShop: "all",
      sold: "all",
      publish: "all",
      visible: "all",
      review: "all",
      ignored: "all",
      keyword: "",
      shopId: "all",
      syncState: "all",
      range: "all",
      from: "",
      to: "",
      page: 1,
    });
  }

  const emptyState = (
    <Empty className="border-0 py-12">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icons.product />
        </EmptyMedia>
        <EmptyTitle>
          {hasFilters ? "未找到匹配的商品" : "暂无同步的闲鱼商品"}
        </EmptyTitle>
        <EmptyDescription>
          {hasFilters
            ? "尝试切换状态分组或清空筛选条件。"
            : "点击右上角「同步闲鱼」从授权店铺拉取全量商品，或直接新建闲鱼商品。"}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="flex gap-2">
        {hasFilters ? (
          <Button size="sm" variant="outline" onClick={handleResetFilters}>
            清空筛选
          </Button>
        ) : (
          <LoadingButton
            size="sm"
            variant="outline"
            loading={syncMutation.isPending}
            onClick={() => syncMutation.mutate("full")}
          >
            <Icons.refresh className="size-4" />
            立即全量同步闲鱼
          </LoadingButton>
        )}
      </EmptyContent>
    </Empty>
  );

  return (
    <PageContainer
      pageTitle="商品管理"
      pageDescription="以闲鱼商品为主体统一管理多店商品，双向同步改价与上下架，并按需附加前台网站展示字段。"
      pageHeaderAction={
        <>
          {/* Mobile Header Actions: 1 clean row */}
          <div className="flex w-full items-center gap-2 sm:hidden">
            <Button
              className="flex-1"
              onClick={() =>
                setDialogState({
                  open: true,
                  accountId: undefined,
                  mode: "edit",
                })
              }
            >
              <Icons.add className="size-4" />
              新建闲鱼商品
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <LoadingButton
                    variant="outline"
                    className="shrink-0"
                    loading={syncMutation.isPending}
                    loadingLabel="同步中…"
                  />
                }
              >
                <Icons.refresh className="size-4" />
                同步与批量
                <Icons.chevronDown className="size-3.5" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem
                  className="items-start py-2"
                  onClick={() => syncMutation.mutate("incremental")}
                >
                  <Icons.refresh className="mt-0.5 size-4 shrink-0" />
                  <div className="space-y-0.5">
                    <div className="font-medium">增量同步</div>
                    <div className="text-muted-foreground text-xs">
                      仅拉取最近变动的商品
                    </div>
                  </div>
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="items-start py-2"
                  onClick={() => syncMutation.mutate("full")}
                >
                  <Icons.checks className="mt-0.5 size-4 shrink-0" />
                  <div className="space-y-0.5">
                    <div className="font-medium">全量对账</div>
                    <div className="text-muted-foreground text-xs">
                      拉取全店并回查超 6 个月商品
                    </div>
                  </div>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="items-start py-2"
                  onClick={() =>
                    setBatchEnrichState({
                      open: true,
                      scope: "pending_shop",
                      autoShowInShop: true,
                      selectedItems: [],
                    })
                  }
                >
                  <Icons.sparkles className="mt-0.5 size-4 shrink-0" />
                  <div className="space-y-0.5">
                    <div className="font-medium">批量 AI 上架</div>
                    <div className="text-muted-foreground text-xs">
                      批量提取属性并上架前台网站
                    </div>
                  </div>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {/* Desktop Header Actions */}
          <div className="hidden flex-wrap items-center gap-2 sm:flex">
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <LoadingButton
                    variant="outline"
                    loading={syncMutation.isPending}
                    loadingLabel="同步中…"
                  />
                }
              >
                <Icons.refresh className="size-4" />
                同步闲鱼
                <Icons.chevronDown className="size-3.5" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem
                  className="items-start py-2"
                  onClick={() => syncMutation.mutate("incremental")}
                >
                  <Icons.refresh className="mt-0.5 size-4 shrink-0" />
                  <div className="space-y-0.5">
                    <div className="font-medium">增量同步</div>
                    <div className="text-muted-foreground text-xs">
                      仅拉取最近变动的商品
                    </div>
                  </div>
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="items-start py-2"
                  onClick={() => syncMutation.mutate("full")}
                >
                  <Icons.checks className="mt-0.5 size-4 shrink-0" />
                  <div className="space-y-0.5">
                    <div className="font-medium">全量对账</div>
                    <div className="text-muted-foreground text-xs">
                      拉取全店并回查超 6 个月商品
                    </div>
                  </div>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <Button
              variant="outline"
              onClick={() =>
                setBatchEnrichState({
                  open: true,
                  scope: "pending_shop",
                  autoShowInShop: true,
                  selectedItems: [],
                })
              }
            >
              <Icons.sparkles className="size-4" />
              批量 AI 上架
            </Button>

            <Button
              onClick={() =>
                setDialogState({
                  open: true,
                  accountId: undefined,
                  mode: "edit",
                })
              }
            >
              <Icons.add className="size-4" />
              新建闲鱼商品
            </Button>
          </div>
        </>
      }
    >
      <div className="flex flex-1 flex-col gap-4">
        <PublicationRecovery />
        {accountsQuery.isError ? (
          <Alert variant="destructive">
            <Icons.alertCircle className="size-4" />
            <AlertDescription>
              {errorMessage(accountsQuery.error, "加载商品列表失败")}
            </AlertDescription>
          </Alert>
        ) : null}

        {/* Mobile Filter Bar: 1 row search + Filter Sheet trigger + active chips */}
        <div className="space-y-2 sm:hidden">
          <div className="flex items-center gap-2">
            <form
              className="relative flex-1"
              onSubmit={(e) => {
                e.preventDefault();
                void setParams({ keyword: keywordInput.trim(), page: 1 });
              }}
            >
              <Icons.search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
              <Input
                className={cn("pl-8", keywordInput && "pr-8")}
                placeholder="搜标题 / 序列号 / 管家ID / 邮箱"
                value={keywordInput}
                onChange={(e) => setKeywordInput(e.target.value)}
              />
              {keywordInput ? (
                <Button
                  variant="ghost"
                  type="button"
                  aria-label="清空搜索"
                  className="h-auto p-0 hover:bg-transparent dark:hover:bg-transparent text-muted-foreground hover:text-foreground absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer transition-colors"
                  onClick={() => {
                    setKeywordInput("");
                    void setParams({ keyword: "", page: 1 });
                  }}
                >
                  <Icons.close className="size-3.5" />
                </Button>
              ) : null}
            </form>
            <Button
              type="button"
              variant="outline"
              className="shrink-0"
              onClick={() => setMobileFilterOpen(true)}
            >
              <Icons.filter className="text-muted-foreground size-4" />
              筛选
            </Button>
          </div>

          {activeFilterChips.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {activeFilterChips.map((chip) => (
                <Badge
                  key={chip.key}
                  variant="secondary"
                  className="gap-1 pr-1.5 font-normal"
                >
                  <span>{chip.label}</span>
                  <Button
                    variant="ghost"
                    type="button"
                    aria-label={`移除 ${chip.label}`}
                    className="h-auto p-0 hover:bg-transparent dark:hover:bg-transparent text-muted-foreground hover:text-foreground cursor-pointer rounded-full p-0.5 transition-colors"
                    onClick={chip.onRemove}
                  >
                    <Icons.close className="size-3" />
                  </Button>
                </Badge>
              ))}
              <Button
                variant="ghost"
                type="button"
                className="h-auto p-0 hover:bg-transparent dark:hover:bg-transparent text-muted-foreground hover:text-foreground ml-1 cursor-pointer text-xs transition-colors"
                onClick={handleResetFilters}
              >
                清空
              </Button>
            </div>
          ) : null}
        </div>

        {/* Desktop Filter Toolbar */}
        <div className="hidden flex-wrap items-center justify-between gap-2 sm:flex lg:flex-nowrap">
          <form
            className="flex min-w-0 flex-1 flex-wrap items-center gap-2 lg:flex-nowrap"
            onSubmit={(e) => {
              e.preventDefault();
              void setParams({ keyword: keywordInput.trim(), page: 1 });
            }}
          >
            <div className="relative w-full sm:max-w-80 sm:min-w-68 sm:flex-1">
              <Icons.search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
              <Input
                className={cn("pl-8", keywordInput && "pr-8")}
                placeholder="搜标题 / 序列号 / 管家ID / 邮箱"
                value={keywordInput}
                onChange={(e) => setKeywordInput(e.target.value)}
              />
              {keywordInput ? (
                <Button
                  variant="ghost"
                  type="button"
                  aria-label="清空搜索"
                  className="h-auto p-0 hover:bg-transparent dark:hover:bg-transparent text-muted-foreground hover:text-foreground absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer transition-colors"
                  onClick={() => {
                    setKeywordInput("");
                    void setParams({ keyword: "", page: 1 });
                  }}
                >
                  <Icons.close className="size-3.5" />
                </Button>
              ) : null}
            </div>

            <Select
              items={REMOTE_STATUS_OPTIONS}
              value={params.remoteStatus}
              onValueChange={(value) =>
                void setParams({ remoteStatus: value ?? "all", page: 1 })
              }
            >
              <SelectTrigger className="w-32 shrink-0">
                <SelectValue placeholder="商品状态" />
              </SelectTrigger>
              <SelectContent>
                {REMOTE_STATUS_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              items={SHOW_IN_SHOP_OPTIONS}
              value={params.showInShop}
              onValueChange={(value) =>
                void setParams({ showInShop: value ?? "all", page: 1 })
              }
            >
              <SelectTrigger className="w-32 shrink-0">
                <SelectValue placeholder="展示意愿" />
              </SelectTrigger>
              <SelectContent>
                {SHOW_IN_SHOP_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              items={shopOptions}
              value={params.shopId}
              onValueChange={(val) =>
                void setParams({ shopId: val ?? "all", page: 1 })
              }
            >
              <SelectTrigger className="w-32 shrink-0">
                <SelectValue placeholder="全部店铺" />
              </SelectTrigger>
              <SelectContent>
                {shopOptions.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Popover>
              <PopoverTrigger
                render={
                  <Button
                    type="button"
                    variant="outline"
                    className="shrink-0"
                  />
                }
              >
                <Icons.filter className="text-muted-foreground size-4" />
                更多筛选
              </PopoverTrigger>
              <PopoverContent
                align="start"
                className="max-h-[80dvh] w-80 space-y-3 overflow-y-auto p-3.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">更多筛选</span>
                  {moreFilterCount > 0 ? (
                    <Button
                      variant="ghost"
                      type="button"
                      className="h-auto p-0 hover:bg-transparent dark:hover:bg-transparent text-muted-foreground hover:text-foreground cursor-pointer text-xs transition-colors"
                      onClick={handleResetMoreFilters}
                    >
                      清空
                    </Button>
                  ) : null}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {EXTRA_FILTERS.map(({ key, label, options }) => (
                    <Choice
                      key={key}
                      label={label}
                      options={[...options]}
                      value={params[key]}
                      onChange={(value) =>
                        void setParams({ [key]: value, page: 1 })
                      }
                    />
                  ))}
                  <div className="space-y-1.5">
                    <span className="text-muted-foreground text-xs">
                      成交状态
                    </span>
                    <Select
                      items={SOLD_OPTIONS}
                      value={params.sold}
                      onValueChange={(value) =>
                        void setParams({ sold: value ?? "all", page: 1 })
                      }
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="成交状态" />
                      </SelectTrigger>
                      <SelectContent>
                        {SOLD_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-muted-foreground text-xs">
                      忽略状态
                    </span>
                    <Select
                      items={IGNORED_OPTIONS}
                      value={params.ignored}
                      onValueChange={(value) =>
                        void setParams({ ignored: value ?? "all", page: 1 })
                      }
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="忽略状态" />
                      </SelectTrigger>
                      <SelectContent>
                        {IGNORED_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-muted-foreground text-xs">
                    同步状态
                  </span>
                  <Select
                    items={SYNC_STATE_OPTIONS}
                    value={params.syncState}
                    onValueChange={(val) =>
                      void setParams({ syncState: val ?? "all", page: 1 })
                    }
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="同步状态" />
                    </SelectTrigger>
                    <SelectContent>
                      {SYNC_STATE_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <span className="text-muted-foreground text-xs">
                    更新时间
                  </span>
                  <DateRangePicker
                    className="w-full"
                    presets={DATE_PRESET_ITEMS as unknown as DateRangePreset[]}
                    selectedPreset={params.range}
                    value={dateRange}
                    onPresetChange={(preset) =>
                      void setParams({
                        range: preset,
                        from: "",
                        to: "",
                        page: 1,
                      })
                    }
                    onChange={(range) =>
                      void setParams({
                        range: range?.from || range?.to ? "custom" : "all",
                        from: range?.from
                          ? format(range.from, "yyyy-MM-dd")
                          : "",
                        to: range?.to ? format(range.to, "yyyy-MM-dd") : "",
                        page: 1,
                      })
                    }
                    onReset={() =>
                      void setParams({
                        range: "all",
                        from: "",
                        to: "",
                        page: 1,
                      })
                    }
                  />
                </div>
              </PopoverContent>
            </Popover>

            {hasFilters ? (
              <Button
                type="button"
                variant="ghost"
                className="shrink-0 px-2"
                onClick={handleResetFilters}
              >
                <Icons.close className="size-3.5" />
                重置
              </Button>
            ) : null}
          </form>

          <div className="flex shrink-0 items-center gap-2">
            <Select
              items={SORT_OPTIONS}
              value={params.sort}
              onValueChange={(val) =>
                void setParams({
                  sort: val ?? ACCOUNT_SORT.latest,
                  page: 1,
                })
              }
            >
              <SelectTrigger className="w-32 shrink-0">
                <SelectValue placeholder="排序" />
              </SelectTrigger>
              <SelectContent>
                {SORT_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <DataTableViewOptions table={table} align="end" />
          </div>
        </div>

        {/* Desktop DataTable */}
        <div className="hidden min-h-[480px] flex-1 flex-col sm:flex">
          {accountsQuery.isLoading ? (
            <DataTableSkeleton
              columnCount={11}
              rowCount={8}
              withViewOptions={false}
              withPagination
            />
          ) : (
            <DataTable
              table={table}
              emptyState={emptyState}
              pageSizeOptions={[10, 20, 50]}
              totalCount={total}
              actionBar={
                <table.Subscribe selector={(state) => state.rowSelection}>
                  {() => {
                    const selectedRows = table
                      .getSelectedRowModel()
                      .rows.map((r) => r.original);
                    const selectedIds = selectedRows.map((r) => r.id);
                    const selectedTargets: BatchEnrichTarget[] =
                      selectedRows.map((r) => ({
                        id: r.id,
                        productId: r.productId,
                        title: r.title,
                        price: r.price,
                        showInShop: r.showInShop,
                        serialNumber: r.serialNumber,
                        attributeCount: r.attributeValues.length,
                      }));
                    return (
                      <div className="border-border bg-muted/40 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2 text-xs">
                        <div className="flex items-center gap-2 font-medium">
                          <span>已选 {selectedRows.length} 件商品</span>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setMirror(selectedRows)}
                          >
                            批量预览与操作
                          </Button>
                          <Button
                            variant="ghost"
                            type="button"
                            className="h-auto p-0 hover:bg-transparent dark:hover:bg-transparent text-muted-foreground hover:text-foreground cursor-pointer underline underline-offset-2"
                            onClick={() => table.resetRowSelection()}
                          >
                            取消选择
                          </Button>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            size="sm"
                            disabled={bulkMutation.isPending}
                            onClick={() =>
                              setBatchEnrichState({
                                open: true,
                                scope: "selected",
                                autoShowInShop: true,
                                selectedItems: selectedTargets,
                              })
                            }
                          >
                            <Icons.sparkles className="size-3.5" />
                            AI 提取并上架前台
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={bulkMutation.isPending}
                            onClick={() =>
                              setBatchEnrichState({
                                open: true,
                                scope: "selected",
                                autoShowInShop: false,
                                selectedItems: selectedTargets,
                              })
                            }
                          >
                            <Icons.bolt className="size-3.5" />
                            仅 AI 提取属性
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={bulkMutation.isPending}
                            onClick={() =>
                              bulkMutation.mutate({
                                accountIds: selectedIds,
                                operation: "show_in_shop",
                              })
                            }
                          >
                            <Icons.eye className="size-3.5" />
                            上架前台
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={bulkMutation.isPending}
                            onClick={() =>
                              bulkMutation.mutate({
                                accountIds: selectedIds,
                                operation: "hide_from_shop",
                              })
                            }
                          >
                            <Icons.eyeOff className="size-3.5" />
                            隐藏前台
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive hover:text-destructive"
                            disabled={bulkMutation.isPending}
                            onClick={() =>
                              bulkMutation.mutate({
                                accountIds: selectedIds,
                                operation: "ignore",
                              })
                            }
                          >
                            <Icons.ban className="size-3.5" />
                            忽略杂项
                          </Button>
                        </div>
                      </div>
                    );
                  }}
                </table.Subscribe>
              }
              aria-busy={
                accountsQuery.isPlaceholderData ||
                accountsQuery.isFetching ||
                undefined
              }
              className={cn(
                "transition-opacity",
                (accountsQuery.isPlaceholderData || accountsQuery.isFetching) &&
                  "opacity-60 delay-150",
              )}
            />
          )}
        </div>

        {/* Mobile Cards */}
        <div className="space-y-3 sm:hidden">
          {accountsQuery.isLoading ? (
            Array.from({ length: 4 }).map((_, i) => (
              <Card key={i} className="py-0 shadow-none">
                <CardContent className="space-y-2 p-4">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-4 w-1/2" />
                </CardContent>
              </Card>
            ))
          ) : rows.length === 0 ? (
            <div className="border-border rounded-xl border">{emptyState}</div>
          ) : (
            rows.map((item) => (
              <Card key={item.id} className="py-0 shadow-none">
                <CardContent className="space-y-2.5 p-4 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="line-clamp-1 text-sm font-medium">
                        {item.title}
                      </div>
                      <div className="text-muted-foreground mt-0.5 flex flex-wrap gap-1.5">
                        <span>{item.shopName}</span>
                        <span>·</span>
                        <span>{item.serialNumber ?? `#${item.productId}`}</span>
                      </div>
                    </div>
                    <span className="font-mono text-sm font-semibold">
                      {formatPrice(item.price)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <XianyuRemoteStatusBadge status={item.remoteStatus} />
                      <span>
                        {publishNames[String(item.publishStatus)] ??
                          item.publishStatus}{" "}
                        · {saleLabel(item)}
                      </span>
                      {item.visibleInShop ? (
                        <StatusBadge tone="success">前台已展</StatusBadge>
                      ) : (
                        <StatusBadge tone="neutral">前台隐藏</StatusBadge>
                      )}
                    </div>
                    {renderActions(item)}
                  </div>
                </CardContent>
              </Card>
            ))
          )}
          {pageCount > 1 ? (
            <div className="flex items-center justify-between pt-2 text-sm">
              <span className="text-muted-foreground">
                第 {params.page} / {pageCount} 页 · 共 {total} 条
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={params.page <= 1}
                  onClick={() => {
                    void setParams({ page: params.page - 1 });
                    scrollPageToTop();
                  }}
                >
                  上一页
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={params.page >= pageCount}
                  onClick={() => {
                    void setParams({ page: params.page + 1 });
                    scrollPageToTop();
                  }}
                >
                  下一页
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Product Editor Dialog */}
      {!!mirror.length && (
        <MirrorDialog
          rows={mirror}
          close={() => setMirror([])}
          refresh={refreshAll}
        />
      )}
      <Dialog
        open={!!timing}
        onOpenChange={(open) => {
          if (!open) {
            setTiming(null);
            setPublishTime("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {publishTime ? "定时上架" : "恢复库存并上架"}
            </DialogTitle>
            <DialogDescription>{timing?.title}</DialogDescription>
          </DialogHeader>
          {timing?.stock === 0 && (
            <p>
              当前库存为 0。请确认该账号仍可出售，系统会先恢复库存为
              1，核实后再上架。
            </p>
          )}
          {timing?.review && (
            <p>请先在「核对差异、库存与成交」处理待核实事项。</p>
          )}
          {publishTime && (
            <BeijingDateTime
              label="上架时间"
              required
              value={publishTime.trim()}
              onChange={(v) => setPublishTime(v || " ")}
            />
          )}
          <Button
            disabled={
              !!timing?.review ||
              statusMutation.isPending ||
              publishTime === " "
            }
            onClick={() => {
              if (timing)
                statusMutation.mutate({
                  item: timing,
                  status: ACCOUNT_STATUS.listed,
                  schedule: publishTime
                    ? publishTime.replace("T", " ") + ":00"
                    : undefined,
                });
            }}
          >
            确认{timing?.stock === 0 ? "恢复库存并" : ""}上架
          </Button>
        </DialogContent>
      </Dialog>
      <AccountDialog
        open={dialogState.open}
        accountId={dialogState.accountId}
        mode={dialogState.mode}
        onClose={() => setDialogState({ open: false, mode: "edit" })}
      />

      {/* Quick Price Edit Dialog */}
      <Dialog
        open={Boolean(priceTarget)}
        onOpenChange={(open) => (!open ? setPriceTarget(null) : undefined)}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>快捷修改闲鱼售价</DialogTitle>
            <DialogDescription>
              {priceTarget?.title}（仅提交改价接口，不影响闲鱼图文内容）
            </DialogDescription>
          </DialogHeader>
          {priceTarget && (
            <SingleFieldForm
              key={priceTarget.id}
              id="quick-price"
              name="price"
              initialValue={String(priceTarget.price)}
              label="新售价（元）"
              onSave={(value) =>
                quickPriceMutation.mutateAsync({
                  item: priceTarget,
                  price: Number(value),
                })
              }
            />
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPriceTarget(null)}>
              取消
            </Button>
            <LoadingButton
              loading={quickPriceMutation.isPending}
              loadingLabel="提交中…"
              type="submit"
              form="quick-price"
            >
              确认改价
            </LoadingButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Sell / Fill Sold Price Dialog */}
      <Dialog
        open={Boolean(sellTarget)}
        onOpenChange={(open) => (!open ? setSellTarget(null) : undefined)}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {sellTarget?.saleId ? "补录成交信息" : "确认商品已售出"}
            </DialogTitle>
            <DialogDescription>
              {sellTarget?.saleId
                ? "补齐实际成交信息。有成本依据的成交会计入利润统计。"
                : "确认后将立即关闭前台展示、释放绑定邮箱，并向闲管家发送下架请求。"}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <div className="text-muted-foreground text-xs">
              挂牌价：{sellTarget ? formatPrice(sellTarget.price) : "—"} ·
              成本价：
              {sellTarget && sellTarget.costKnown !== false
                ? formatPrice(sellTarget.costPrice)
                : "—"}
            </div>
            {sellTarget && (
              <form
                id="sell-price"
                className="space-y-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!soldAt || !saleSource)
                    return toast.error("请选择实际成交时间和成交渠道");
                  const f = new FormData(e.currentTarget);
                  sellMutation.mutate({
                    id: sellTarget.id,
                    soldPrice: Number(f.get("soldPrice")),
                    saleSource: saleSource as "wechat" | "xianyu" | "other",
                    soldAt: new Date(soldAt + ":00+08:00").toISOString(),
                    remark: (f.get("remark") as string) || undefined,
                  });
                }}
              >
                <Field>
                  <FieldLabel htmlFor="sale-amount">
                    实际成交价（元）
                  </FieldLabel>
                  <Input
                    id="sale-amount"
                    name="soldPrice"
                    type="number"
                    min="0"
                    step=".01"
                    required
                    defaultValue={sellTarget.soldPrice}
                  />
                </Field>
                <BeijingDateTime
                  required
                  label="实际成交时间"
                  value={soldAt}
                  onChange={setSoldAt}
                />
                <Choice
                  label="成交渠道"
                  required
                  value={saleSource}
                  onChange={setSaleSource}
                  options={[
                    { value: "", label: "请选择" },
                    { value: "wechat", label: "微信" },
                    { value: "xianyu", label: "闲鱼" },
                    { value: "other", label: "其他" },
                  ]}
                />
                <Field>
                  <FieldLabel htmlFor="sale-remark">成交备注</FieldLabel>
                  <Input id="sale-remark" name="remark" />
                </Field>
              </form>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSellTarget(null)}>
              取消
            </Button>
            <LoadingButton
              disabled={!soldAt || !saleSource}
              loading={sellMutation.isPending}
              loadingLabel="提交中…"
              type="submit"
              form="sell-price"
            >
              确认提交
            </LoadingButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Draft Confirm Modal */}
      <AlertModal
        isOpen={Boolean(deleteTarget)}
        loading={deleteMutation.isPending}
        title="删除闲鱼草稿商品"
        description={`将申请删除远端草稿 ${deleteTarget?.productId}，本地记录、历史和邮箱保留。`}
        confirmLabel="确认删除"
        variant="destructive"
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
      />
      <Sheet open={mobileFilterOpen} onOpenChange={setMobileFilterOpen}>
        <SheetContent
          side="bottom"
          className="flex max-h-[85vh] flex-col gap-0 rounded-t-2xl p-0"
        >
          <SheetHeader className="border-border shrink-0 border-b px-5 py-4">
            <SheetTitle>筛选与排序</SheetTitle>
            <SheetDescription>
              按状态、店铺、同步情况与更新时间组合筛选商品。
            </SheetDescription>
          </SheetHeader>

          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            <div className="grid grid-cols-2 gap-3">
              {EXTRA_FILTERS.map(({ key, label, options }) => (
                <Choice
                  key={key}
                  label={label}
                  options={[...options]}
                  value={params[key]}
                  onChange={(value) =>
                    void setParams({ [key]: value, page: 1 })
                  }
                />
              ))}
              <div className="space-y-1.5">
                <span className="text-muted-foreground text-xs">商品状态</span>
                <Select
                  items={REMOTE_STATUS_OPTIONS}
                  value={params.remoteStatus}
                  onValueChange={(value) =>
                    void setParams({ remoteStatus: value ?? "all", page: 1 })
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="商品状态" />
                  </SelectTrigger>
                  <SelectContent>
                    {REMOTE_STATUS_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <span className="text-muted-foreground text-xs">展示意愿</span>
                <Select
                  items={SHOW_IN_SHOP_OPTIONS}
                  value={params.showInShop}
                  onValueChange={(value) =>
                    void setParams({ showInShop: value ?? "all", page: 1 })
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="展示意愿" />
                  </SelectTrigger>
                  <SelectContent>
                    {SHOW_IN_SHOP_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <span className="text-muted-foreground text-xs">成交状态</span>
                <Select
                  items={SOLD_OPTIONS}
                  value={params.sold}
                  onValueChange={(value) =>
                    void setParams({ sold: value ?? "all", page: 1 })
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="成交状态" />
                  </SelectTrigger>
                  <SelectContent>
                    {SOLD_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <span className="text-muted-foreground text-xs">忽略状态</span>
                <Select
                  items={IGNORED_OPTIONS}
                  value={params.ignored}
                  onValueChange={(value) =>
                    void setParams({ ignored: value ?? "all", page: 1 })
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="忽略状态" />
                  </SelectTrigger>
                  <SelectContent>
                    {IGNORED_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <span className="text-muted-foreground text-xs">所属店铺</span>
                <Select
                  items={shopOptions}
                  value={params.shopId}
                  onValueChange={(val) =>
                    void setParams({ shopId: val ?? "all", page: 1 })
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="全部店铺" />
                  </SelectTrigger>
                  <SelectContent>
                    {shopOptions.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <span className="text-muted-foreground text-xs">同步状态</span>
                <Select
                  items={SYNC_STATE_OPTIONS}
                  value={params.syncState}
                  onValueChange={(val) =>
                    void setParams({ syncState: val ?? "all", page: 1 })
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="同步状态" />
                  </SelectTrigger>
                  <SelectContent>
                    {SYNC_STATE_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-muted-foreground text-xs">更新时间</span>
              <DateRangePicker
                className="w-full"
                presets={DATE_PRESET_ITEMS as unknown as DateRangePreset[]}
                selectedPreset={params.range}
                value={dateRange}
                onPresetChange={(preset) =>
                  void setParams({ range: preset, from: "", to: "", page: 1 })
                }
                onChange={(range) =>
                  void setParams({
                    range: range?.from || range?.to ? "custom" : "all",
                    from: range?.from ? format(range.from, "yyyy-MM-dd") : "",
                    to: range?.to ? format(range.to, "yyyy-MM-dd") : "",
                    page: 1,
                  })
                }
                onReset={() =>
                  void setParams({ range: "all", from: "", to: "", page: 1 })
                }
              />
            </div>

            <div className="space-y-1.5">
              <span className="text-muted-foreground text-xs">排序方式</span>
              <Select
                items={SORT_OPTIONS}
                value={params.sort}
                onValueChange={(val) =>
                  void setParams({
                    sort: val ?? ACCOUNT_SORT.latest,
                    page: 1,
                  })
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="排序" />
                </SelectTrigger>
                <SelectContent>
                  {SORT_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <SheetFooter className="border-border shrink-0 flex-row gap-2 border-t px-5 py-3.5">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={() => {
                handleResetFilters();
                setMobileFilterOpen(false);
              }}
            >
              重置筛选
            </Button>
            <Button
              type="button"
              className="flex-1"
              onClick={() => setMobileFilterOpen(false)}
            >
              查看结果（{total}）
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <BatchEnrichDialog
        open={batchEnrichState.open}
        initialScope={batchEnrichState.scope}
        initialAutoShowInShop={batchEnrichState.autoShowInShop}
        selectedItems={batchEnrichState.selectedItems}
        onClose={() =>
          setBatchEnrichState((prev) => ({ ...prev, open: false }))
        }
        onCompleted={() => {
          table.resetRowSelection();
          refreshAll();
          void queryClient.invalidateQueries({ queryKey: ["statistics"] });
        }}
      />
    </PageContainer>
  );
}
