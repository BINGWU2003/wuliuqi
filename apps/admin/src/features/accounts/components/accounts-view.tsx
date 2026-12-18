"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import {
  ACCOUNT_SORT,
  ACCOUNT_STATUS,
  ACCOUNT_STATUS_LABELS,
  DEFAULT_GAME_KEY,
  type AccountSort,
  type AdminAccount,
} from "@wuliuqi/types";
import { format } from "date-fns";
import Image from "next/image";
import Link from "next/link";
import { parseAsInteger, parseAsString, useQueryStates } from "nuqs";
import { useMemo, useState } from "react";
import type { DateRange } from "react-day-picker";
import { toast } from "sonner";
import { z } from "zod";
import { CellTooltip } from "@/components/cell-tooltip";
import { DataTable } from "@/components/data-table/data-table";
import { DataTableSkeleton } from "@/components/data-table/data-table-skeleton";
import { DataTableViewOptions } from "@/components/data-table/data-table-view-options";
import { Icons } from "@/components/icons";
import PageContainer from "@/components/layout/page-container";

import { AccountStatusBadge } from "@/components/status-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { Spinner } from "@/components/ui/spinner";
import { useDataTable } from "@/hooks/use-data-table";
import { channelLabel } from "@/lib/channel-label";
import {
  deleteAccount,
  requestJson,
  fetchAccounts,
  sellAccount,
  updateAccountStatus,
} from "@/lib/client-api";
import type { DataTableFeatures } from "@/lib/data-table-features";
import { errorMessage } from "@/lib/feedback";
import { useAppForm } from "@/lib/form";
import { formatDate, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AccountDialog } from "./account-dialog";

const DATE_PRESET_ITEMS = [
  { value: "all", label: "全部日期" },
  { value: "today", label: "今天" },
  { value: "this_week", label: "本周" },
  { value: "this_month", label: "本月" },
  { value: "last_month", label: "上月" },
  { value: "last_7_days", label: "近 7 天" },
  { value: "last_30_days", label: "近 30 天" },
] as const;

const STATUS_OPTIONS = [
  { value: "all", label: "全部状态" },
  {
    value: String(ACCOUNT_STATUS.listed),
    label: ACCOUNT_STATUS_LABELS[ACCOUNT_STATUS.listed],
  },
  {
    value: String(ACCOUNT_STATUS.unlisted),
    label: ACCOUNT_STATUS_LABELS[ACCOUNT_STATUS.unlisted],
  },
  {
    value: String(ACCOUNT_STATUS.sold),
    label: ACCOUNT_STATUS_LABELS[ACCOUNT_STATUS.sold],
  },
];

const SORT_OPTIONS: Array<{ value: AccountSort; label: string }> = [
  { value: ACCOUNT_SORT.latest, label: "最近更新" },
  { value: ACCOUNT_SORT.priceAsc, label: "标价从低到高" },
  { value: ACCOUNT_SORT.priceDesc, label: "标价从高到低" },
];

function parseDateValue(value: string): Date | undefined {
  if (!value) return undefined;
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return undefined;
  return new Date(year, month - 1, day);
}

function getPresetDates(
  range: string,
  now = new Date(),
): DateRange | undefined {
  if (range === "all" || range === "custom") return undefined;
  const from = new Date(now);
  const to = new Date(now);
  from.setHours(0, 0, 0, 0);
  to.setHours(23, 59, 59, 999);

  if (range === "this_week") {
    const daysSinceMonday = (from.getDay() + 6) % 7;
    from.setDate(from.getDate() - daysSinceMonday);
  } else if (range === "this_month") {
    from.setDate(1);
  } else if (range === "last_month") {
    from.setDate(1);
    from.setMonth(from.getMonth() - 1);
    to.setDate(0);
  } else if (range === "last_7_days") {
    from.setDate(from.getDate() - 6);
  } else if (range === "last_30_days") {
    from.setDate(from.getDate() - 29);
  }

  return { from, to };
}

function getDateRangeBounds(range: string, fromStr: string, toStr: string) {
  if (range === "all") return {};
  if (range === "custom") {
    if (!fromStr || !toStr || fromStr > toStr) return {};
    return {
      updatedFrom: new Date(`${fromStr}T00:00:00`).toISOString(),
      updatedTo: new Date(`${toStr}T23:59:59.999`).toISOString(),
    };
  }
  const presetDates = getPresetDates(range);
  if (!presetDates?.from || !presetDates.to) return {};
  return {
    updatedFrom: presetDates.from.toISOString(),
    updatedTo: presetDates.to.toISOString(),
  };
}

export function AccountsView() {
  const queryClient = useQueryClient();
  const [params, setParams] = useQueryStates(
    {
      page: parseAsInteger.withDefault(1),
      perPage: parseAsInteger.withDefault(20),
      q: parseAsString.withDefault(""),
      status: parseAsString.withDefault("all"),
      sort: parseAsString.withDefault(ACCOUNT_SORT.latest),
      range: parseAsString.withDefault("all"),
      from: parseAsString.withDefault(""),
      to: parseAsString.withDefault(""),
      create: parseAsString,
      edit: parseAsInteger,
      view: parseAsInteger,
    },
    { history: "replace", shallow: true },
  );

  const [keywordInput, setKeywordInput] = useState(params.q);
  const [deleteTarget, setDeleteTarget] = useState<AdminAccount | null>(null);
  const [removeDraft, setRemoveDraft] = useState(false);
  const removal = useQuery({
    queryKey: ["removal", deleteTarget?.id],
    queryFn: () =>
      requestJson<{ productId?: string; shop?: string; canDelete: boolean }>(
        "/api/xianyu?view=remove&accountId=" + deleteTarget?.id,
      ),
    enabled: !!deleteTarget,
    retry: false,
    gcTime: 0,
  });
  const [sellTarget, setSellTarget] = useState<AdminAccount | null>(null);

  const sellForm = useAppForm({
    defaultValues: {
      soldPrice: 0 as number | undefined,
    },
    validators: {
      onSubmit: z.object({
        soldPrice: z
          .number({ error: "请输入有效的成交价" })
          .min(0, "成交价不能小于 0"),
      }),
    },
    onSubmit: async ({ value }) => {
      if (!sellTarget) return;
      await sellMutation.mutateAsync({
        account: sellTarget,
        soldPrice: value.soldPrice ?? 0,
      });
    },
  });

  const dateBounds = useMemo(
    () => getDateRangeBounds(params.range, params.from, params.to),
    [params.range, params.from, params.to],
  );

  const datePresets = useMemo<DateRangePreset[]>(
    () =>
      DATE_PRESET_ITEMS.map((item) => ({
        value: item.value,
        label: item.label,
        range: getPresetDates(item.value),
      })),
    [],
  );

  const selectedDateRange = useMemo<DateRange | undefined>(() => {
    if (params.range === "custom") {
      const from = parseDateValue(params.from);
      const to = parseDateValue(params.to);
      return from || to ? { from, to } : undefined;
    }
    return getPresetDates(params.range);
  }, [params.range, params.from, params.to]);

  const queryParams = useMemo(
    () => ({
      game_key: DEFAULT_GAME_KEY,
      page: params.page,
      limit: params.perPage,
      keyword: params.q || undefined,
      status:
        params.status === "all"
          ? undefined
          : (Number(params.status) as AdminAccount["status"]),
      sort: params.sort as AccountSort,
      updated_from: dateBounds.updatedFrom,
      updated_to: dateBounds.updatedTo,
    }),
    [
      params.page,
      params.perPage,
      params.q,
      params.status,
      params.sort,
      dateBounds,
    ],
  );

  const accountsQuery = useQuery({
    queryKey: ["accounts", "list", queryParams],
    queryFn: () => fetchAccounts(queryParams),
    placeholderData: keepPreviousData,
  });

  const invalidateAccounts = () => {
    void queryClient.invalidateQueries({ queryKey: ["accounts"] });
    void queryClient.invalidateQueries({ queryKey: ["statistics"] });
    void queryClient.invalidateQueries({ queryKey: ["emails"] });
    void queryClient.invalidateQueries({ queryKey: ["xianyu"] });
  };

  const toggleStatusMutation = useMutation({
    mutationFn: async (account: AdminAccount) => {
      const nextStatus =
        account.status === ACCOUNT_STATUS.listed
          ? ACCOUNT_STATUS.unlisted
          : ACCOUNT_STATUS.listed;
      return {
        wasListed: account.status === ACCOUNT_STATUS.listed,
        updated: await updateAccountStatus(
          account.id,
          nextStatus,
          account.gameKey,
        ),
      };
    },
    onSuccess: ({ wasListed, updated }) => {
      if (
        updated.xianyuSync &&
        !["cancelled", "confirmed"].includes(updated.xianyuSync)
      ) {
        toast.warning(
          updated.status === ACCOUNT_STATUS.listed
            ? "商城已上架，闲鱼尚未确认，请查看同步日志"
            : "商城已下架，闲鱼尚未确认，请查看同步日志",
        );
      } else {
        toast.success(wasListed ? "账号已下架" : "账号已上架");
      }
      invalidateAccounts();
    },
    onError: (err) => toast.error(errorMessage(err, "状态更新失败")),
  });

  const sellMutation = useMutation({
    mutationFn: async ({
      account,
      soldPrice,
    }: {
      account: AdminAccount;
      soldPrice: number;
    }) => sellAccount(account.id, soldPrice, account.gameKey),
    onSuccess: (sold) => {
      setSellTarget(null);
      if (
        sold.xianyuSync &&
        !["confirmed", "cancelled"].includes(sold.xianyuSync)
      ) {
        toast.warning("账号已出售，闲鱼下架尚未确认，请查看同步日志");
      } else {
        toast.success("账号已出售，邮箱已解绑");
      }
      invalidateAccounts();
    },
    onError: (err) => toast.error(errorMessage(err, "出售失败")),
  });

  const deleteMutation = useMutation({
    mutationFn: async (account: AdminAccount) =>
      deleteAccount(
        account.id,
        account.gameKey,
        removeDraft && removal.data?.canDelete
          ? removal.data.productId
          : undefined,
      ),
    onSuccess: () => {
      setDeleteTarget(null);
      setRemoveDraft(false);
      toast.success("账号已删除");
      invalidateAccounts();
    },
    onError: (err) => toast.error(errorMessage(err, "删除失败")),
  });

  const isMutating =
    toggleStatusMutation.isPending ||
    sellMutation.isPending ||
    deleteMutation.isPending;

  const dialogOpen = Boolean(params.create || params.edit || params.view);
  const dialogMode: "edit" | "view" = params.view ? "view" : "edit";
  const dialogAccountId = params.view ?? params.edit ?? undefined;

  const closeDialog = () => {
    void setParams({ create: null, edit: null, view: null });
  };

  const openSellDialog = (account: AdminAccount) => {
    setSellTarget(account);
    sellForm.reset({
      soldPrice: account.status === 3 ? undefined : account.price,
    });
  };

  const accounts = accountsQuery.data?.list ?? [];
  const total = accountsQuery.data?.pagination.total ?? 0;
  const totalPages = accountsQuery.data?.pagination.totalPages ?? 1;

  const columns = useMemo<ColumnDef<DataTableFeatures, AdminAccount>[]>(
    () => [
      {
        id: "account",
        accessorKey: "title",
        header: "账号",
        size: 320,
        enableHiding: false,
        meta: { label: "账号" },
        cell: ({ row }) => {
          const account = row.original;
          return (
            <div className="flex min-w-64 items-center gap-3">
              <div className="border-border bg-muted relative size-12 shrink-0 overflow-hidden rounded-md border">
                {account.images[0] ? (
                  <Image
                    fill
                    alt={account.title}
                    className="object-cover"
                    sizes="48px"
                    src={account.images[0]}
                    unoptimized
                  />
                ) : (
                  <div className="text-muted-foreground flex size-full items-center justify-center">
                    <Icons.media className="size-4" />
                  </div>
                )}
              </div>
              <div className="min-w-0">
                <CellTooltip
                  text={account.title}
                  className="max-w-52 font-medium"
                />
                <div className="text-muted-foreground mt-1 flex items-center gap-1.5 text-xs">
                  <Badge
                    variant="secondary"
                    className="h-5 font-mono text-[11px]"
                  >
                    {account.serialNumber}
                  </Badge>
                  <span>{account.images.length} 图</span>
                </div>
              </div>
            </div>
          );
        },
      },
      {
        id: "attributes",
        accessorKey: "attributeValues",
        header: "属性",
        size: 210,
        meta: { label: "属性" },
        cell: ({ row }) => {
          const attrs = row.original.attributeValues ?? [];
          if (attrs.length === 0) {
            return <span className="text-muted-foreground">-</span>;
          }
          return (
            <div className="flex max-w-52 flex-wrap gap-1">
              {attrs.slice(0, 3).map((attr) => (
                <Badge
                  key={attr.key}
                  variant="outline"
                  className="text-[11px] font-normal"
                >
                  {attr.label}: {attr.displayValue}
                </Badge>
              ))}
              {attrs.length > 3 ? (
                <Badge variant="secondary" className="text-[11px]">
                  +{attrs.length - 3}
                </Badge>
              ) : null}
            </div>
          );
        },
      },
      {
        id: "price",
        accessorKey: "price",
        header: "售价",
        size: 110,
        meta: { label: "售价" },
        cell: ({ row }) => (
          <span className="text-destructive font-mono font-semibold tabular-nums">
            {formatPrice(row.original.price)}
          </span>
        ),
      },
      {
        id: "costPrice",
        accessorKey: "costPrice",
        header: "成本",
        size: 110,
        meta: { label: "成本" },
        cell: ({ row }) => (
          <span className="text-muted-foreground font-mono tabular-nums">
            {formatPrice(row.original.costPrice)}
          </span>
        ),
      },
      {
        id: "soldPrice",
        accessorKey: "soldPrice",
        header: "成交价",
        size: 110,
        meta: { label: "成交价" },
        cell: ({ row }) =>
          row.original.status === ACCOUNT_STATUS.sold ? (
            <span className="font-mono tabular-nums">
              {row.original.soldPrice == null
                ? "待补充"
                : formatPrice(row.original.soldPrice)}
            </span>
          ) : (
            <span className="text-muted-foreground">-</span>
          ),
      },
      {
        id: "profit",
        accessorKey: "profit",
        header: "毛利润",
        size: 110,
        meta: { label: "毛利润" },
        cell: ({ row }) =>
          row.original.status === ACCOUNT_STATUS.sold &&
          row.original.profit !== undefined ? (
            <span className="font-mono tabular-nums">
              {formatPrice(row.original.profit)}
            </span>
          ) : (
            <span className="text-muted-foreground">-</span>
          ),
      },
      {
        id: "email",
        accessorKey: "email",
        header: "绑定邮箱",
        size: 210,
        meta: { label: "绑定邮箱" },
        cell: ({ row }) => (
          <CellTooltip
            text={row.original.email}
            className="text-muted-foreground max-w-48"
          />
        ),
      },
      {
        id: "status",
        accessorKey: "status",
        header: "销售状态",
        size: 100,
        meta: { label: "销售状态" },
        cell: ({ row }) => (
          <>
            <AccountStatusBadge status={row.original.status} />
            {row.original.status === ACCOUNT_STATUS.sold &&
              row.original.soldPrice == null && (
                <button
                  className="block text-xs underline"
                  onClick={() => openSellDialog(row.original)}
                >
                  待补成交信息
                </button>
              )}
          </>
        ),
      },
      {
        id: "linked",
        header: "闲鱼关联",
        size: 90,
        meta: { label: "闲鱼关联" },
        cell: ({ row }) => (row.original.xianyuLinked ? "已关联" : "未关联"),
      },
      {
        id: "shop",
        header: "发布店铺",
        size: 110,
        meta: { label: "发布店铺" },
        cell: ({ row }) => row.original.publishShopName ?? "仅商城销售",
      },
      {
        id: "sync",
        header: "同步状态",
        size: 100,
        meta: { label: "同步状态" },
        cell: ({ row }) =>
          row.original.xianyuSync ? (
            <Link
              className={cn(
                "underline",
                ["failed", "unknown", "conflict"].includes(
                  row.original.xianyuSync,
                ) && "text-destructive",
              )}
              href={"/dashboard/xianyu/sync?accountId=" + row.original.id}
            >
              {channelLabel(row.original.xianyuSync)}
            </Link>
          ) : (
            "—"
          ),
      },
      {
        id: "updatedAt",
        accessorKey: "updatedAt",
        header: "更新时间",
        size: 150,
        meta: { label: "更新时间" },
        cell: ({ row }) => (
          <span className="text-muted-foreground text-xs tabular-nums">
            {formatDate(row.original.updatedAt)}
          </span>
        ),
      },
      {
        id: "actions",
        header: () => <div className="text-right">操作</div>,
        size: 130,
        enableHiding: false,
        cell: ({ row }) => {
          const account = row.original;
          const isSold = account.status === ACCOUNT_STATUS.sold;
          return (
            <div className="flex items-center justify-end gap-1">
              <Button
                size="sm"
                variant="ghost"
                className="h-8 px-2"
                onClick={() =>
                  void setParams(
                    isSold ? { view: account.id } : { edit: account.id },
                  )
                }
              >
                {isSold ? (
                  <Icons.eye className="size-4" />
                ) : (
                  <Icons.edit className="size-4" />
                )}
                {isSold ? "查看" : "编辑"}
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label="更多操作"
                    >
                      <Icons.moreHorizontal className="size-4" />
                    </Button>
                  }
                />
                <DropdownMenuContent align="end" className="w-36">
                  <DropdownMenuItem
                    disabled={isMutating || isSold}
                    onClick={() => toggleStatusMutation.mutate(account)}
                  >
                    {account.status === ACCOUNT_STATUS.listed ? (
                      <Icons.download className="size-4" />
                    ) : (
                      <Icons.upload className="size-4" />
                    )}
                    {isSold
                      ? "已出售"
                      : account.status === ACCOUNT_STATUS.listed
                        ? "下架"
                        : "上架"}
                  </DropdownMenuItem>
                  {!isSold ? (
                    <DropdownMenuItem
                      disabled={isMutating}
                      onClick={() => openSellDialog(account)}
                    >
                      <Icons.currencyYen className="size-4" />
                      标记售出
                    </DropdownMenuItem>
                  ) : null}
                  <DropdownMenuItem
                    render={
                      <Link
                        href={
                          "/dashboard/xianyu/operations?accountId=" + account.id
                        }
                      />
                    }
                  >
                    商品历史
                  </DropdownMenuItem>
                  {account.status === 2 &&
                    (account.xianyuLinked ||
                      account.xianyuSync === "failed") && (
                      <DropdownMenuItem
                        onClick={async () => {
                          if (!window.confirm("确认解除关联并忽略原闲鱼商品？"))
                            return;
                          try {
                            await requestJson("/api/xianyu", {
                              method: "POST",
                              body: JSON.stringify({
                                action: "detach",
                                accountId: account.id,
                              }),
                            });
                            invalidateAccounts();
                            toast.success("已解除关联");
                          } catch (e) {
                            toast.error(errorMessage(e, "解绑失败"));
                          }
                        }}
                      >
                        解除闲鱼关联
                      </DropdownMenuItem>
                    )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    disabled={isMutating || account.status !== 2}
                    variant="destructive"
                    onClick={() => setDeleteTarget(account)}
                  >
                    <Icons.trash className="size-4" />
                    删除账号
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isMutating],
  );

  const { table } = useDataTable({
    data: accounts,
    columns,
    pageCount: Math.max(totalPages, 1),
    shallow: true,
    initialState: {
      pagination: { pageIndex: params.page - 1, pageSize: params.perPage },
      columnPinning: { start: [], end: ["actions"] },
    },
  });

  const hasFilters = Boolean(
    params.q ||
    params.status !== "all" ||
    params.sort !== ACCOUNT_SORT.latest ||
    params.range !== "all",
  );

  function handleSearchSubmit(event: React.FormEvent) {
    event.preventDefault();
    void setParams({ q: keywordInput.trim() || null, page: 1 });
  }

  function handleResetFilters() {
    setKeywordInput("");
    void setParams({
      q: null,
      status: "all",
      sort: ACCOUNT_SORT.latest,
      range: "all",
      from: null,
      to: null,
      page: 1,
    });
  }

  const accountsEmptyState = hasFilters ? (
    <Empty className="border-0 py-12">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icons.search />
        </EmptyMedia>
        <EmptyTitle>未找到匹配的账号</EmptyTitle>
        <EmptyDescription>
          尝试更换搜索关键词或筛选条件，或清空筛选查看全部账号。
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button variant="outline" size="sm" onClick={handleResetFilters}>
          清空筛选
        </Button>
      </EmptyContent>
    </Empty>
  ) : (
    <Empty className="border-0 py-12">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icons.package />
        </EmptyMedia>
        <EmptyTitle>暂无账号数据</EmptyTitle>
        <EmptyDescription>
          新建第一个账号以开始管理库存与销售记录。
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button
          size="sm"
          onClick={() =>
            void setParams({ create: "1", edit: null, view: null })
          }
        >
          <Icons.add className="size-4" />
          新建账号
        </Button>
      </EmptyContent>
    </Empty>
  );

  return (
    <PageContainer
      pageTitle="账号管理"
      pageDescription={`共 ${total} 个账号，支持按状态、日期范围与关键词筛选，并直接弹窗编辑。`}
      pageHeaderAction={
        <>
          <Button
            onClick={() =>
              void setParams({ create: "1", edit: null, view: null })
            }
          >
            <Icons.add className="size-4" />
            新建账号
          </Button>
        </>
      }
    >
      <div className="flex flex-1 flex-col gap-4">
        {accountsQuery.isError ? (
          <Alert variant="destructive">
            <Icons.alertCircle className="size-4" />
            <AlertDescription>
              {errorMessage(accountsQuery.error, "加载账号列表失败")}
            </AlertDescription>
          </Alert>
        ) : null}

        {/* Filter Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <form
            onSubmit={handleSearchSubmit}
            className="flex flex-1 flex-wrap items-center gap-2"
          >
            <div className="relative w-full sm:w-64">
              <Icons.search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
              <Input
                placeholder="搜索序列号、标题、邮箱..."
                className="pl-8"
                value={keywordInput}
                onChange={(event) => setKeywordInput(event.target.value)}
              />
            </div>

            <Select
              items={STATUS_OPTIONS}
              value={params.status}
              onValueChange={(value) => {
                if (value) void setParams({ status: value, page: 1 });
              }}
            >
              <SelectTrigger className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              items={SORT_OPTIONS}
              value={params.sort}
              onValueChange={(value) => {
                if (value) void setParams({ sort: value, page: 1 });
              }}
            >
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SORT_OPTIONS.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <DateRangePicker
              className="w-full sm:w-auto sm:min-w-44"
              placeholder="全部日期"
              presets={datePresets}
              selectedPreset={params.range}
              value={selectedDateRange}
              onPresetChange={(presetValue) => {
                void setParams({
                  range: presetValue,
                  from: null,
                  to: null,
                  page: 1,
                });
              }}
              onChange={(nextRange) => {
                if (!nextRange?.from) {
                  void setParams({
                    range: "all",
                    from: null,
                    to: null,
                    page: 1,
                  });
                  return;
                }
                const fromStr = format(nextRange.from, "yyyy-MM-dd");
                const toStr = nextRange.to
                  ? format(nextRange.to, "yyyy-MM-dd")
                  : "";
                void setParams({
                  range: "custom",
                  from: fromStr,
                  to: toStr || null,
                  page: 1,
                });
              }}
              onReset={() =>
                void setParams({ range: "all", from: null, to: null, page: 1 })
              }
            />

            <Button type="submit" variant="secondary">
              查询
            </Button>

            {hasFilters ? (
              <Button
                type="button"
                variant="ghost"
                onClick={handleResetFilters}
              >
                <Icons.close className="size-4" />
                重置
              </Button>
            ) : null}
          </form>

          <div className="hidden items-center gap-2 sm:flex">
            <Button
              size="icon"
              variant="outline"
              aria-label="刷新列表"
              disabled={accountsQuery.isFetching}
              onClick={() => void accountsQuery.refetch()}
            >
              <Icons.refresh
                className={cn(
                  "size-4",
                  accountsQuery.isFetching && "animate-spin",
                )}
              />
            </Button>
            <DataTableViewOptions table={table} align="end" />
          </div>
        </div>

        {/* Desktop DataTable */}
        <div className="hidden min-h-[520px] flex-1 flex-col sm:flex">
          {accountsQuery.isLoading ? (
            <DataTableSkeleton
              columnCount={8}
              rowCount={10}
              withViewOptions={false}
              withPagination
              cellWidths={[
                "44px",
                "104px",
                "220px",
                "96px",
                "104px",
                "112px",
                "128px",
                "88px",
              ]}
            />
          ) : (
            <DataTable
              table={table}
              emptyState={accountsEmptyState}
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

        {/* Mobile Card View */}
        <div
          aria-busy={
            accountsQuery.isPlaceholderData ||
            accountsQuery.isFetching ||
            undefined
          }
          className={cn(
            "space-y-3 transition-opacity sm:hidden",
            !accountsQuery.isLoading &&
              (accountsQuery.isPlaceholderData || accountsQuery.isFetching) &&
              "opacity-60 delay-150",
          )}
        >
          {accountsQuery.isLoading ? (
            Array.from({ length: 4 }).map((_, index) => (
              <Card key={index} className="py-0 shadow-none">
                <CardContent className="space-y-3 p-3.5">
                  <div className="flex gap-3">
                    <Skeleton className="size-16 shrink-0 rounded-lg" />
                    <div className="flex-1 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <Skeleton className="h-5 w-20 rounded-full" />
                        <Skeleton className="h-5 w-14 rounded-full" />
                      </div>
                      <Skeleton className="h-4 w-4/5" />
                      <Skeleton className="h-3.5 w-2/5" />
                    </div>
                  </div>
                  <div className="border-border flex items-center justify-between border-t pt-2.5">
                    <Skeleton className="h-4 w-24" />
                    <div className="flex gap-2">
                      <Skeleton className="h-8 w-14 rounded-md" />
                      <Skeleton className="h-8 w-14 rounded-md" />
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))
          ) : accounts.length === 0 ? (
            <div className="border-border rounded-xl border">
              {accountsEmptyState}
            </div>
          ) : (
            accounts.map((account) => {
              const isSold = account.status === ACCOUNT_STATUS.sold;
              return (
                <Card key={account.id} className="py-0 shadow-none">
                  <CardContent className="space-y-3 p-3.5">
                    <div className="flex gap-3">
                      <div className="border-border bg-muted relative size-16 shrink-0 overflow-hidden rounded-lg border">
                        {account.images[0] ? (
                          <Image
                            fill
                            alt={account.title}
                            className="object-cover"
                            sizes="64px"
                            src={account.images[0]}
                            unoptimized
                          />
                        ) : null}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <Badge
                            variant="secondary"
                            className="font-mono text-[11px]"
                          >
                            {account.serialNumber}
                          </Badge>
                          <AccountStatusBadge status={account.status} />
                        </div>
                        <p className="mt-1 line-clamp-2 text-sm font-medium">
                          {account.title}
                        </p>
                        <div className="mt-1.5 flex items-baseline gap-2 text-xs">
                          <span className="text-destructive font-mono text-sm font-semibold">
                            {formatPrice(account.price)}
                          </span>
                          <span className="text-muted-foreground font-mono">
                            成本 {formatPrice(account.costPrice)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="text-muted-foreground flex items-center justify-between text-xs">
                      <span className="truncate">
                        {account.email || "未绑定邮箱"}
                      </span>
                      <Link
                        href={`/dashboard/xianyu/operations?accountId=${account.id}`}
                        className="shrink-0 underline underline-offset-2"
                      >
                        {account.xianyuLinked ? "已关联" : "未关联"} ·{" "}
                        {account.publishShopName ?? "仅商城销售"} ·{" "}
                        {channelLabel(account.xianyuSync)}
                      </Link>
                    </div>

                    <div className="border-border flex items-center justify-between gap-2 border-t pt-2.5">
                      <Button
                        size="sm"
                        variant="outline"
                        className="flex-1"
                        onClick={() =>
                          void setParams(
                            isSold
                              ? { view: account.id }
                              : { edit: account.id },
                          )
                        }
                      >
                        {isSold ? "查看详情" : "编辑账号"}
                      </Button>
                      {isSold && account.soldPrice == null && (
                        <Button
                          size="sm"
                          onClick={() => openSellDialog(account)}
                        >
                          补成交价
                        </Button>
                      )}
                      {!isSold ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={isMutating}
                          onClick={() => toggleStatusMutation.mutate(account)}
                        >
                          {account.status === ACCOUNT_STATUS.listed
                            ? "下架"
                            : "上架"}
                        </Button>
                      ) : null}
                      {!isSold ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isMutating}
                          onClick={() => openSellDialog(account)}
                        >
                          售出
                        </Button>
                      ) : null}
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label="删除账号"
                        disabled={isMutating || account.status !== 2}
                        onClick={() => setDeleteTarget(account)}
                      >
                        <Icons.trash className="text-destructive size-4" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })
          )}

          {totalPages > 1 ? (
            <div className="flex items-center justify-between pt-1">
              <Button
                size="sm"
                variant="outline"
                disabled={params.page <= 1}
                onClick={() =>
                  void setParams({ page: Math.max(1, params.page - 1) })
                }
              >
                上一页
              </Button>
              <span className="text-muted-foreground text-xs tabular-nums">
                第 {params.page} / {totalPages} 页
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={params.page >= totalPages}
                onClick={() =>
                  void setParams({
                    page: Math.min(totalPages, params.page + 1),
                  })
                }
              >
                下一页
              </Button>
            </div>
          ) : null}
        </div>
      </div>

      {/* Create / Edit / View Dialog */}
      <AccountDialog
        open={dialogOpen}
        accountId={dialogAccountId}
        mode={dialogMode}
        onClose={closeDialog}
      />

      {/* Sell Dialog */}
      <Dialog
        open={Boolean(sellTarget)}
        onOpenChange={(open) => {
          if (!open && !sellMutation.isPending) {
            setSellTarget(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {sellTarget?.status === 3 ? "补充成交信息" : "标记账号售出"}
            </DialogTitle>
            <DialogDescription>
              {sellTarget?.status === 3
                ? "请填写实际成交价，保存后计入利润。"
                : "确认售出后将自动解绑邮箱。"}
              {sellTarget?.serialNumber} · {sellTarget?.title}
            </DialogDescription>
          </DialogHeader>
          <form
            id="sell-account-form"
            className="py-2"
            onSubmit={(event) => {
              event.preventDefault();
              void sellForm.handleSubmit();
            }}
          >
            <sellForm.AppField name="soldPrice">
              {(field) => (
                <field.TextField
                  label="成交价（元）"
                  required
                  type="number"
                  min={0}
                  step="0.01"
                />
              )}
            </sellForm.AppField>
          </form>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={sellMutation.isPending}
              onClick={() => setSellTarget(null)}
            >
              取消
            </Button>
            <sellForm.AppForm>
              <sellForm.SubmitButton form="sell-account-form">
                确认售出
              </sellForm.SubmitButton>
            </sellForm.AppForm>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open && !deleteMutation.isPending) {
            setDeleteTarget(null);
            setRemoveDraft(false);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>删除账号</DialogTitle>
            <DialogDescription>
              {deleteTarget?.serialNumber} · {deleteTarget?.title}
              ，删除后不可恢复。
            </DialogDescription>
          </DialogHeader>
          {removal.isFetching && (
            <div
              role="status"
              className="text-muted-foreground flex items-center gap-2 text-sm"
            >
              <Spinner className="size-4" />
              <span>正在核实销售状态…</span>
            </div>
          )}
          {removal.error && (
            <p role="alert">
              {errorMessage(removal.error, "核实失败，请稍后重试")}
            </p>
          )}
          {removal.data?.productId && (
            <div className="space-y-2 text-sm">
              <p>
                {removal.data.shop} · {removal.data.productId}
              </p>
              <label>
                <input
                  type="checkbox"
                  disabled={!removal.data.canDelete || deleteMutation.isPending}
                  checked={removeDraft}
                  onChange={(e) => setRemoveDraft(e.target.checked)}
                />{" "}
                同时删除闲鱼商品
              </label>
              {!removal.data.canDelete && (
                <p>
                  仅支持删除闲管家草稿或待发布商品。已下架商品请在闲鱼 App
                  手动删除。
                </p>
              )}
            </div>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              disabled={deleteMutation.isPending}
              onClick={() => {
                setDeleteTarget(null);
                setRemoveDraft(false);
              }}
            >
              取消
            </Button>
            <LoadingButton
              variant="destructive"
              loading={deleteMutation.isPending}
              loadingLabel="删除中…"
              disabled={!removal.isSuccess || removal.isFetching}
              onClick={() =>
                deleteTarget && deleteMutation.mutate(deleteTarget)
              }
            >
              确认删除
            </LoadingButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
