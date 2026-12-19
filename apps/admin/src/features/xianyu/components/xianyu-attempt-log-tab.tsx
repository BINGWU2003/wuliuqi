"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import type { syncLogs } from "@wuliuqi/domain";
import { format } from "date-fns";
import { parseAsInteger, parseAsString, useQueryStates } from "nuqs";
import { useEffect, useMemo, useState } from "react";
import type { DateRange } from "react-day-picker";
import { CellTooltip } from "@/components/cell-tooltip";
import { DataTable } from "@/components/data-table/data-table";
import { DataTableSkeleton } from "@/components/data-table/data-table-skeleton";
import { DataTableViewOptions } from "@/components/data-table/data-table-view-options";
import { Icons } from "@/components/icons";
import { SyncDirectionBadge, SyncResultBadge } from "@/components/status-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DateRangePicker,
  type DateRangePreset,
} from "@/components/ui/date-range-picker";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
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
import { XIANYU_ENDPOINT } from "@/features/xianyu/constants";
import { useDataTable } from "@/hooks/use-data-table";
import { fetchLocalShops, requestJson } from "@/lib/client-api";
import type { DataTableFeatures } from "@/lib/data-table-features";
import { errorMessage } from "@/lib/feedback";
import { formatDisplayValue } from "@/lib/format";
import { cn, scrollPageToTop } from "@/lib/utils";

type SyncLogsData = Awaited<ReturnType<typeof syncLogs>>;
type SyncLogRow = SyncLogsData["list"][number];

const PAGE_SIZE = 30;

const DIRECTION_OPTIONS = [
  { value: "__all", label: "全部方向" },
  { value: "in", label: "闲鱼 → 后台" },
  { value: "out", label: "后台 → 闲鱼" },
  { value: "system", label: "系统" },
];

const RESULT_OPTIONS = [
  { value: "__all", label: "全部结果" },
  { value: "done", label: "成功" },
  { value: "verifying", label: "确认中" },
  { value: "failed", label: "失败" },
];

const DATE_PRESETS: DateRangePreset[] = [
  { value: "all", label: "全部时间" },
  { value: "today", label: "今天" },
  { value: "7d", label: "近 7 天" },
  { value: "30d", label: "近 30 天" },
];

function parseDateValue(value: string): Date | undefined {
  if (!value) return undefined;
  const parsed = new Date(`${value}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

export function XianyuAttemptLogTab({
  viewSelector,
  onSwitchTab,
}: {
  viewSelector?: React.ReactNode;
  onSwitchTab: (tab: "alerts" | "queue") => void;
}) {
  const [params, setParams] = useQueryStates(
    {
      account: parseAsString.withDefault(""),
      accountId: parseAsString.withDefault(""),
      shopId: parseAsString.withDefault(""),
      direction: parseAsString.withDefault(""),
      result: parseAsString.withDefault(""),
      from: parseAsString.withDefault(""),
      to: parseAsString.withDefault(""),
      logPage: parseAsInteger.withDefault(1),
    },
    { shallow: true },
  );

  const effectiveAccount = params.account || params.accountId;
  const [accountInput, setAccountInput] = useState(effectiveAccount);
  const [selectedLog, setSelectedLog] = useState<SyncLogRow | null>(null);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const shopsQuery = useQuery({
    queryKey: ["xianyu", "shops"],
    queryFn: fetchLocalShops,
    staleTime: 60_000,
  });

  const shopOptions = useMemo(
    () => [
      { value: "__all", label: "全部店铺" },
      ...(shopsQuery.data?.shops ?? []).map((s) => ({
        value: s.id,
        label: s.name,
      })),
    ],
    [shopsQuery.data?.shops],
  );

  useEffect(() => {
    setAccountInput(effectiveAccount);
  }, [effectiveAccount]);

  useEffect(() => {
    const trimmed = accountInput.trim();
    if (trimmed === effectiveAccount) return;
    const timer = window.setTimeout(() => {
      void setParams({ account: trimmed, accountId: "", logPage: 1 });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [accountInput, effectiveAccount, setParams]);

  const queryParams = useMemo(() => {
    const search = new URLSearchParams({
      view: "logs",
      page: String(params.logPage),
    });
    if (effectiveAccount) search.set("account", effectiveAccount);
    if (params.shopId) search.set("shopId", params.shopId);
    if (params.direction) search.set("direction", params.direction);
    if (params.result) search.set("result", params.result);
    if (params.from) {
      search.set("from", new Date(`${params.from}T00:00:00`).toISOString());
    }
    if (params.to) {
      search.set("to", new Date(`${params.to}T24:00:00`).toISOString());
    }
    return search.toString();
  }, [
    effectiveAccount,
    params.direction,
    params.from,
    params.logPage,
    params.result,
    params.shopId,
    params.to,
  ]);

  const logsQuery = useQuery({
    queryKey: ["xianyu", "logs", queryParams],
    queryFn: () =>
      requestJson<SyncLogsData>(`${XIANYU_ENDPOINT}?${queryParams}`),
    placeholderData: keepPreviousData,
  });

  const rows = useMemo(
    () => logsQuery.data?.list ?? [],
    [logsQuery.data?.list],
  );
  const total = logsQuery.data?.count ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const dateRange = useMemo<DateRange | undefined>(() => {
    const from = parseDateValue(params.from);
    const to = parseDateValue(params.to);
    if (!from && !to) return undefined;
    return { from, to };
  }, [params.from, params.to]);

  const moreFilterCount =
    Number(Boolean(params.shopId)) + Number(Boolean(params.from || params.to));

  const mobileFilterCount =
    Number(Boolean(params.direction)) +
    Number(Boolean(params.result)) +
    moreFilterCount;

  const hasFilters = Boolean(effectiveAccount || mobileFilterCount > 0);

  const activeFilterChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; onRemove: () => void }> =
      [];
    if (params.direction) {
      const label =
        DIRECTION_OPTIONS.find((o) => o.value === params.direction)?.label ??
        params.direction;
      chips.push({
        key: "direction",
        label: `方向: ${label}`,
        onRemove: () => void setParams({ direction: "", logPage: 1 }),
      });
    }
    if (params.result) {
      const label =
        RESULT_OPTIONS.find((o) => o.value === params.result)?.label ??
        params.result;
      chips.push({
        key: "result",
        label: `结果: ${label}`,
        onRemove: () => void setParams({ result: "", logPage: 1 }),
      });
    }
    if (params.shopId) {
      const label =
        shopOptions.find((o) => o.value === params.shopId)?.label ??
        params.shopId;
      chips.push({
        key: "shopId",
        label: `店铺: ${label}`,
        onRemove: () => void setParams({ shopId: "", logPage: 1 }),
      });
    }
    if (params.from || params.to) {
      chips.push({
        key: "date",
        label: `时间: ${params.from || "…"} ~ ${params.to || "…"}`,
        onRemove: () => void setParams({ from: "", to: "", logPage: 1 }),
      });
    }
    return chips;
  }, [
    params.direction,
    params.result,
    params.shopId,
    params.from,
    params.to,
    shopOptions,
    setParams,
  ]);

  function handleResetMoreFilters() {
    void setParams({ shopId: "", from: "", to: "", logPage: 1 });
  }

  function handleSubmitSearch(event: React.FormEvent) {
    event.preventDefault();
    void setParams({
      account: accountInput.trim(),
      accountId: "",
      logPage: 1,
    });
  }

  function handleResetFilters() {
    setAccountInput("");
    void setParams({
      account: "",
      accountId: "",
      shopId: "",
      direction: "",
      result: "",
      from: "",
      to: "",
      logPage: 1,
    });
  }

  function handlePresetChange(preset: string) {
    const today = new Date();
    if (preset === "all") {
      void setParams({ from: "", to: "", logPage: 1 });
      return;
    }
    const end = format(today, "yyyy-MM-dd");
    const startDate = new Date(today);
    if (preset === "7d") startDate.setDate(today.getDate() - 6);
    if (preset === "30d") startDate.setDate(today.getDate() - 29);
    void setParams({
      from: format(startDate, "yyyy-MM-dd"),
      to: end,
      logPage: 1,
    });
  }

  const columns = useMemo<ColumnDef<DataTableFeatures, SyncLogRow>[]>(
    () => [
      {
        id: "createdAt",
        accessorKey: "createdAt",
        header: "时间",
        size: 164,
        enableSorting: false,
        meta: { label: "时间" },
        cell: ({ row }) => (
          <span className="text-muted-foreground font-mono text-xs tabular-nums">
            {new Date(row.original.createdAt).toLocaleString()}
          </span>
        ),
      },
      {
        id: "target",
        accessorFn: (row) => row.serialNumber ?? row.productId ?? "系统",
        header: "账号 / 商品",
        size: 148,
        enableSorting: false,
        enableHiding: false,
        meta: { label: "账号 / 商品" },
        cell: ({ row }) => (
          <span className="font-mono text-xs font-medium">
            {row.original.serialNumber ?? row.original.productId ?? "系统"}
          </span>
        ),
      },
      {
        id: "direction",
        accessorKey: "direction",
        header: "方向",
        size: 112,
        enableSorting: false,
        meta: { label: "方向" },
        cell: ({ row }) => (
          <SyncDirectionBadge direction={row.original.direction} />
        ),
      },
      {
        id: "action",
        accessorKey: "action",
        header: "动作",
        size: 112,
        enableSorting: false,
        meta: { label: "动作" },
        cell: ({ row }) => (
          <span className="font-mono text-xs">{row.original.action}</span>
        ),
      },
      {
        id: "result",
        accessorKey: "result",
        header: "结果",
        size: 96,
        enableSorting: false,
        meta: { label: "结果" },
        cell: ({ row }) => <SyncResultBadge result={row.original.result} />,
      },
      {
        id: "message",
        accessorKey: "message",
        header: "摘要信息",
        size: 260,
        enableSorting: false,
        meta: { label: "摘要信息" },
        cell: ({ row }) => (
          <CellTooltip
            text={row.original.message}
            className="text-muted-foreground max-w-60 text-xs"
          />
        ),
      },
      {
        id: "actions",
        header: () => <div className="text-right">操作</div>,
        size: 132,
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                className="text-primary hover:text-primary/80 inline-flex cursor-pointer items-center gap-1 text-xs font-medium whitespace-nowrap transition-colors outline-none focus-visible:underline"
                onClick={() => setSelectedLog(item)}
              >
                <Icons.eye className="size-3.5" />
                详情
              </button>
              {item.result === "failed" ? (
                <button
                  type="button"
                  className="text-primary hover:text-primary/80 inline-flex cursor-pointer items-center gap-1 text-xs font-medium whitespace-nowrap transition-colors outline-none focus-visible:underline"
                  onClick={() => onSwitchTab("queue")}
                >
                  <Icons.bolt className="size-3.5" />
                  处理
                </button>
              ) : null}
            </div>
          );
        },
      },
    ],
    [onSwitchTab],
  );

  const { table } = useDataTable({
    data: rows,
    columns,
    pageCount,
    shallow: true,
    queryKeys: { page: "logPage" },
    initialState: {
      pagination: { pageIndex: params.logPage - 1, pageSize: PAGE_SIZE },
      columnPinning: { start: [], end: ["actions"] },
    },
    getRowId: (row) => String(row.id),
  });

  const emptyState = hasFilters ? (
    <Empty className="border-0 py-12">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icons.search />
        </EmptyMedia>
        <EmptyTitle>未找到匹配的同步记录</EmptyTitle>
        <EmptyDescription>
          尝试调整账号编号、时间范围或结果筛选条件。
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button size="sm" variant="outline" onClick={handleResetFilters}>
          清空筛选
        </Button>
      </EmptyContent>
    </Empty>
  ) : (
    <Empty className="border-0 py-12">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icons.history />
        </EmptyMedia>
        <EmptyTitle>暂无双向同步记录</EmptyTitle>
        <EmptyDescription>
          执行后台发布、增量扫描或收到闲鱼消息推送后，记录将展示在此处。
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );

  return (
    <div className="flex flex-1 flex-col gap-4">
      {logsQuery.isError ? (
        <Alert variant="destructive">
          <Icons.alertCircle className="size-4" />
          <AlertDescription>
            {errorMessage(logsQuery.error, "查询同步记录失败")}
          </AlertDescription>
        </Alert>
      ) : null}

      {/* Mobile Filter Bar: view switcher + 1 row search + Filter Sheet trigger + active chips */}
      <div className="space-y-2 sm:hidden">
        {viewSelector}
        <div className="flex items-center gap-2">
          <form onSubmit={handleSubmitSearch} className="relative flex-1">
            <Icons.search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
            <Input
              className={cn("pl-8", accountInput && "pr-8")}
              placeholder="搜序列号 / ID / 管家编号"
              value={accountInput}
              onChange={(event) => setAccountInput(event.target.value)}
            />
            {accountInput ? (
              <button
                type="button"
                aria-label="清空搜索"
                className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer transition-colors"
                onClick={() => {
                  setAccountInput("");
                  void setParams({ account: "", accountId: "", logPage: 1 });
                }}
              >
                <Icons.close className="size-3.5" />
              </button>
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
            {mobileFilterCount > 0 ? (
              <Badge
                variant="secondary"
                className="h-4 min-w-4 rounded-full px-1 text-[11px] tabular-nums"
              >
                {mobileFilterCount}
              </Badge>
            ) : null}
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
                <button
                  type="button"
                  aria-label={`移除 ${chip.label}`}
                  className="text-muted-foreground hover:text-foreground cursor-pointer rounded-full p-0.5 transition-colors"
                  onClick={chip.onRemove}
                >
                  <Icons.close className="size-3" />
                </button>
              </Badge>
            ))}
            <button
              type="button"
              className="text-muted-foreground hover:text-foreground ml-1 cursor-pointer text-xs transition-colors"
              onClick={handleResetFilters}
            >
              清空
            </button>
          </div>
        ) : null}
      </div>

      {/* Desktop Filter Toolbar: single row + More Filters Popover */}
      <div className="hidden flex-wrap items-center justify-between gap-2 sm:flex lg:flex-nowrap">
        <form
          onSubmit={handleSubmitSearch}
          className="flex min-w-0 flex-1 flex-wrap items-center gap-2 lg:flex-nowrap"
        >
          {viewSelector}
          <div className="relative sm:max-w-72 sm:min-w-60 sm:flex-1">
            <Icons.search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
            <Input
              className={cn("pl-8", accountInput && "pr-8")}
              placeholder="搜序列号 / ID / 管家编号"
              value={accountInput}
              onChange={(event) => setAccountInput(event.target.value)}
            />
            {accountInput ? (
              <button
                type="button"
                aria-label="清空搜索"
                className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer transition-colors"
                onClick={() => {
                  setAccountInput("");
                  void setParams({ account: "", accountId: "", logPage: 1 });
                }}
              >
                <Icons.close className="size-3.5" />
              </button>
            ) : null}
          </div>

          <Select
            items={DIRECTION_OPTIONS}
            value={params.direction || "__all"}
            onValueChange={(value) =>
              void setParams({
                direction: !value || value === "__all" ? "" : value,
                logPage: 1,
              })
            }
          >
            <SelectTrigger className="w-32 shrink-0">
              <SelectValue placeholder="全部方向" />
            </SelectTrigger>
            <SelectContent>
              {DIRECTION_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            items={RESULT_OPTIONS}
            value={params.result || "__all"}
            onValueChange={(value) =>
              void setParams({
                result: !value || value === "__all" ? "" : value,
                logPage: 1,
              })
            }
          >
            <SelectTrigger className="w-28 shrink-0">
              <SelectValue placeholder="全部结果" />
            </SelectTrigger>
            <SelectContent>
              {RESULT_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Popover>
            <PopoverTrigger
              render={
                <Button type="button" variant="outline" className="shrink-0" />
              }
            >
              <Icons.filter className="text-muted-foreground size-4" />
              更多筛选
              {moreFilterCount > 0 ? (
                <Badge
                  variant="secondary"
                  className="h-4 min-w-4 rounded-full px-1 text-[11px] tabular-nums"
                >
                  {moreFilterCount}
                </Badge>
              ) : null}
            </PopoverTrigger>
            <PopoverContent align="start" className="w-76 space-y-3 p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">更多筛选</span>
                {moreFilterCount > 0 ? (
                  <button
                    type="button"
                    className="text-muted-foreground hover:text-foreground cursor-pointer text-xs transition-colors"
                    onClick={handleResetMoreFilters}
                  >
                    清空
                  </button>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <span className="text-muted-foreground text-xs">所属店铺</span>
                <Select
                  items={shopOptions}
                  value={params.shopId || "__all"}
                  onValueChange={(value) =>
                    void setParams({
                      shopId: !value || value === "__all" ? "" : value,
                      logPage: 1,
                    })
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="全部店铺" />
                  </SelectTrigger>
                  <SelectContent>
                    {shopOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <span className="text-muted-foreground text-xs">时间范围</span>
                <DateRangePicker
                  className="w-full"
                  presets={DATE_PRESETS}
                  selectedPreset={!params.from && !params.to ? "all" : "custom"}
                  value={dateRange}
                  onPresetChange={handlePresetChange}
                  onChange={(range) =>
                    void setParams({
                      from: range?.from ? format(range.from, "yyyy-MM-dd") : "",
                      to: range?.to ? format(range.to, "yyyy-MM-dd") : "",
                      logPage: 1,
                    })
                  }
                  onReset={() =>
                    void setParams({ from: "", to: "", logPage: 1 })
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
          <DataTableViewOptions table={table} align="end" />
        </div>
      </div>

      {/* Desktop DataTable */}
      <div className="hidden min-h-[460px] flex-1 flex-col sm:flex">
        {logsQuery.isLoading ? (
          <DataTableSkeleton
            columnCount={7}
            rowCount={8}
            withViewOptions={false}
            withPagination
            cellWidths={[
              "164px",
              "148px",
              "108px",
              "112px",
              "96px",
              "260px",
              "136px",
            ]}
          />
        ) : (
          <DataTable
            table={table}
            emptyState={emptyState}
            pageSizeOptions={[PAGE_SIZE]}
            totalCount={total}
            aria-busy={
              logsQuery.isPlaceholderData || logsQuery.isFetching || undefined
            }
            className={cn(
              "transition-opacity",
              (logsQuery.isPlaceholderData || logsQuery.isFetching) &&
                "opacity-60 delay-150",
            )}
          />
        )}
      </div>

      {/* Mobile Cards */}
      <div
        aria-busy={
          logsQuery.isPlaceholderData || logsQuery.isFetching || undefined
        }
        className={cn(
          "space-y-3 transition-opacity sm:hidden",
          !logsQuery.isLoading &&
            (logsQuery.isPlaceholderData || logsQuery.isFetching) &&
            "opacity-60 delay-150",
        )}
      >
        {logsQuery.isLoading ? (
          Array.from({ length: 4 }).map((_, index) => (
            <Card key={index} className="py-0 shadow-none">
              <CardContent className="space-y-2 p-4">
                <div className="flex gap-2">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-5 w-16 rounded-full" />
                  <Skeleton className="h-5 w-14 rounded-full" />
                </div>
                <Skeleton className="h-3.5 w-full" />
              </CardContent>
            </Card>
          ))
        ) : rows.length === 0 ? (
          <div className="border-border rounded-xl border">{emptyState}</div>
        ) : (
          rows.map((item) => (
            <Card key={item.id} className="py-0 shadow-none">
              <CardContent className="space-y-2 p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-sm font-medium">
                    {item.serialNumber ?? item.productId ?? "系统"}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <SyncDirectionBadge direction={item.direction} />
                    <SyncResultBadge result={item.result} />
                  </div>
                </div>
                <p className="text-muted-foreground">
                  {new Date(item.createdAt).toLocaleString()} · {item.action}
                </p>
                {item.message ? <p>{item.message}</p> : null}
                <div className="border-border flex items-center justify-end gap-4 border-t pt-2.5">
                  <button
                    type="button"
                    className="text-primary hover:text-primary/80 inline-flex cursor-pointer items-center gap-1 text-xs font-medium whitespace-nowrap transition-colors outline-none focus-visible:underline"
                    onClick={() => setSelectedLog(item)}
                  >
                    <Icons.eye className="size-3.5" />
                    查看详情
                  </button>
                  {item.result === "failed" ? (
                    <button
                      type="button"
                      className="text-primary hover:text-primary/80 inline-flex cursor-pointer items-center gap-1 text-xs font-medium whitespace-nowrap transition-colors outline-none focus-visible:underline"
                      onClick={() => onSwitchTab("queue")}
                    >
                      <Icons.bolt className="size-3.5" />
                      处理
                    </button>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ))
        )}

        {pageCount > 1 ? (
          <div className="flex items-center justify-between pt-2 text-sm">
            <span className="text-muted-foreground tabular-nums">
              第 {params.logPage} / {pageCount} 页 · 共 {total} 条
            </span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={params.logPage <= 1 || logsQuery.isFetching}
                onClick={() => {
                  void setParams({ logPage: params.logPage - 1 });
                  scrollPageToTop();
                }}
              >
                上一页
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={params.logPage >= pageCount || logsQuery.isFetching}
                onClick={() => {
                  void setParams({ logPage: params.logPage + 1 });
                  scrollPageToTop();
                }}
              >
                下一页
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      {/* Mobile Filter Sheet */}
      <Sheet open={mobileFilterOpen} onOpenChange={setMobileFilterOpen}>
        <SheetContent
          side="bottom"
          className="flex max-h-[85vh] flex-col gap-0 rounded-t-2xl p-0"
        >
          <SheetHeader className="border-border shrink-0 border-b px-5 py-4">
            <SheetTitle>筛选同步日志</SheetTitle>
            <SheetDescription>
              按同步方向、结果、店铺授权编号与时间范围组合筛选。
            </SheetDescription>
          </SheetHeader>

          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <span className="text-muted-foreground text-xs">同步方向</span>
                <Select
                  items={DIRECTION_OPTIONS}
                  value={params.direction || "__all"}
                  onValueChange={(value) =>
                    void setParams({
                      direction: !value || value === "__all" ? "" : value,
                      logPage: 1,
                    })
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="全部方向" />
                  </SelectTrigger>
                  <SelectContent>
                    {DIRECTION_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <span className="text-muted-foreground text-xs">执行结果</span>
                <Select
                  items={RESULT_OPTIONS}
                  value={params.result || "__all"}
                  onValueChange={(value) =>
                    void setParams({
                      result: !value || value === "__all" ? "" : value,
                      logPage: 1,
                    })
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="全部结果" />
                  </SelectTrigger>
                  <SelectContent>
                    {RESULT_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-muted-foreground text-xs">所属店铺</span>
              <Select
                items={shopOptions}
                value={params.shopId || "__all"}
                onValueChange={(value) =>
                  void setParams({
                    shopId: !value || value === "__all" ? "" : value,
                    logPage: 1,
                  })
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="全部店铺" />
                </SelectTrigger>
                <SelectContent>
                  {shopOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <span className="text-muted-foreground text-xs">时间范围</span>
              <DateRangePicker
                className="w-full"
                presets={DATE_PRESETS}
                selectedPreset={!params.from && !params.to ? "all" : "custom"}
                value={dateRange}
                onPresetChange={handlePresetChange}
                onChange={(range) =>
                  void setParams({
                    from: range?.from ? format(range.from, "yyyy-MM-dd") : "",
                    to: range?.to ? format(range.to, "yyyy-MM-dd") : "",
                    logPage: 1,
                  })
                }
                onReset={() => void setParams({ from: "", to: "", logPage: 1 })}
              />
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

      {/* Log Detail Sheet */}
      <Sheet
        open={Boolean(selectedLog)}
        onOpenChange={(open) => {
          if (!open) setSelectedLog(null);
        }}
      >
        <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-xl">
          {selectedLog ? (
            <>
              <SheetHeader className="border-border border-b px-6 py-4">
                <div className="flex flex-wrap items-center gap-2">
                  <SyncDirectionBadge direction={selectedLog.direction} />
                  <SyncResultBadge result={selectedLog.result} />
                  <span className="text-muted-foreground font-mono text-xs">
                    {selectedLog.action}
                  </span>
                </div>
                <SheetTitle className="mt-1 font-mono text-base">
                  {selectedLog.serialNumber ??
                    selectedLog.productId ??
                    "系统任务"}
                </SheetTitle>
                <SheetDescription>
                  {new Date(selectedLog.createdAt).toLocaleString()}
                </SheetDescription>
              </SheetHeader>

              <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5 text-sm">
                {selectedLog.message ? (
                  <div className="bg-muted/40 border-border rounded-lg border p-3.5 text-xs leading-relaxed">
                    {selectedLog.message}
                  </div>
                ) : null}

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="border-border rounded-lg border p-3">
                    <div className="text-muted-foreground">店铺授权编号</div>
                    <div className="mt-1 font-mono font-medium">
                      {formatDisplayValue(selectedLog.shopId)}
                    </div>
                  </div>
                  <div className="border-border rounded-lg border p-3">
                    <div className="text-muted-foreground">管家商品编号</div>
                    <div className="mt-1 font-mono font-medium">
                      {formatDisplayValue(selectedLog.productId)}
                    </div>
                  </div>
                  <div className="border-border rounded-lg border p-3">
                    <div className="text-muted-foreground">触发来源</div>
                    <div className="mt-1 font-medium">
                      {formatDisplayValue(selectedLog.source)}
                    </div>
                  </div>
                  <div className="border-border rounded-lg border p-3">
                    <div className="text-muted-foreground">重试次数 / 任务</div>
                    <div className="mt-1 font-mono font-medium">
                      第 {selectedLog.attempt} 次 ·{" "}
                      {formatDisplayValue(selectedLog.taskId)}
                    </div>
                  </div>
                </div>

                {selectedLog.changes != null ? (
                  <div className="space-y-2">
                    <h3 className="text-sm font-medium">变更详情（JSON）</h3>
                    <pre className="bg-muted max-h-96 overflow-auto rounded-lg p-3.5 text-xs">
                      {JSON.stringify(selectedLog.changes, null, 2)}
                    </pre>
                  </div>
                ) : null}
              </div>

              <SheetFooter className="border-border flex-row justify-end gap-2 border-t px-6 py-4">
                <Button variant="outline" onClick={() => setSelectedLog(null)}>
                  关闭
                </Button>
                {selectedLog.result === "failed" ? (
                  <Button
                    onClick={() => {
                      setSelectedLog(null);
                      onSwitchTab("queue");
                    }}
                  >
                    前往任务队列重试
                  </Button>
                ) : null}
              </SheetFooter>
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}
