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
import {
  XIANYU_DIRECTION_LABELS,
  XIANYU_ENDPOINT,
} from "@/features/xianyu/constants";
import { useDataTable } from "@/hooks/use-data-table";
import { channelLabel } from "@/lib/channel-label";
import { requestJson } from "@/lib/client-api";
import type { DataTableFeatures } from "@/lib/data-table-features";
import { errorMessage } from "@/lib/feedback";
import { cn } from "@/lib/utils";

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
  { value: "failed", label: "失败" },
  { value: "pending", label: "待确认" },
  { value: "unknown", label: "未知" },
  { value: "conflict", label: "冲突" },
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
  onSwitchTab,
}: {
  onSwitchTab: (tab: "publications" | "queue") => void;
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
  const [shopIdInput, setShopIdInput] = useState(params.shopId);
  const [selectedLog, setSelectedLog] = useState<SyncLogRow | null>(null);

  useEffect(() => {
    setAccountInput(effectiveAccount);
  }, [effectiveAccount]);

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

  const hasFilters = Boolean(
    effectiveAccount ||
    params.shopId ||
    params.direction ||
    params.result ||
    params.from ||
    params.to,
  );

  function handleSubmitSearch(event: React.FormEvent) {
    event.preventDefault();
    void setParams({
      account: accountInput.trim(),
      accountId: "",
      shopId: shopIdInput.trim(),
      logPage: 1,
    });
  }

  function handleResetFilters() {
    setAccountInput("");
    setShopIdInput("");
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
        size: 108,
        enableSorting: false,
        meta: { label: "方向" },
        cell: ({ row }) => (
          <Badge variant="outline">
            {XIANYU_DIRECTION_LABELS[row.original.direction] ??
              row.original.direction}
          </Badge>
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
        cell: ({ row }) => (
          <Badge
            variant={
              row.original.result === "done" ? "secondary" : "destructive"
            }
          >
            {channelLabel(row.original.result)}
          </Badge>
        ),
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
            text={row.original.message || "—"}
            className="text-muted-foreground max-w-60 text-xs"
          />
        ),
      },
      {
        id: "actions",
        header: "操作",
        size: 136,
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="flex items-center justify-end gap-1.5">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setSelectedLog(item)}
              >
                详情
              </Button>
              {item.result !== "done" ? (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    onSwitchTab(
                      item.direction === "out" ? "publications" : "queue",
                    )
                  }
                >
                  处理
                </Button>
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

      <div className="flex flex-wrap items-center justify-between gap-2">
        <form
          onSubmit={handleSubmitSearch}
          className="flex flex-1 flex-wrap items-center gap-2"
        >
          <div className="relative w-full sm:w-52">
            <Icons.search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
            <Input
              className="pl-8"
              placeholder="账号编号 / ID / 管家编号"
              value={accountInput}
              onChange={(event) => setAccountInput(event.target.value)}
            />
          </div>

          <Input
            className="w-full sm:w-36"
            placeholder="店铺授权编号"
            value={shopIdInput}
            onChange={(event) => setShopIdInput(event.target.value)}
          />

          <DateRangePicker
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
            <SelectTrigger className="w-32">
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
            <SelectTrigger className="w-28">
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

          <Button type="submit" variant="secondary">
            查询
          </Button>

          {hasFilters ? (
            <Button type="button" variant="ghost" onClick={handleResetFilters}>
              <Icons.close className="size-4" />
              重置
            </Button>
          ) : null}
        </form>

        <div className="hidden items-center gap-2 sm:flex">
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
                    <Badge variant="outline">
                      {XIANYU_DIRECTION_LABELS[item.direction] ??
                        item.direction}
                    </Badge>
                    <Badge
                      variant={
                        item.result === "done" ? "secondary" : "destructive"
                      }
                    >
                      {channelLabel(item.result)}
                    </Badge>
                  </div>
                </div>
                <p className="text-muted-foreground">
                  {new Date(item.createdAt).toLocaleString()} · {item.action}
                </p>
                {item.message ? <p>{item.message}</p> : null}
                <div className="flex gap-2 pt-1">
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1"
                    onClick={() => setSelectedLog(item)}
                  >
                    查看详情
                  </Button>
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
                onClick={() => void setParams({ logPage: params.logPage - 1 })}
              >
                上一页
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={params.logPage >= pageCount || logsQuery.isFetching}
                onClick={() => void setParams({ logPage: params.logPage + 1 })}
              >
                下一页
              </Button>
            </div>
          </div>
        ) : null}
      </div>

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
                  <Badge variant="outline">
                    {XIANYU_DIRECTION_LABELS[selectedLog.direction] ??
                      selectedLog.direction}
                  </Badge>
                  <Badge
                    variant={
                      selectedLog.result === "done"
                        ? "secondary"
                        : "destructive"
                    }
                  >
                    {channelLabel(selectedLog.result)}
                  </Badge>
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
                      {selectedLog.shopId ?? "—"}
                    </div>
                  </div>
                  <div className="border-border rounded-lg border p-3">
                    <div className="text-muted-foreground">管家商品编号</div>
                    <div className="mt-1 font-mono font-medium">
                      {selectedLog.productId ?? "—"}
                    </div>
                  </div>
                  <div className="border-border rounded-lg border p-3">
                    <div className="text-muted-foreground">触发来源</div>
                    <div className="mt-1 font-medium">{selectedLog.source}</div>
                  </div>
                  <div className="border-border rounded-lg border p-3">
                    <div className="text-muted-foreground">重试次数 / 任务</div>
                    <div className="mt-1 font-mono font-medium">
                      第 {selectedLog.attempt} 次 · {selectedLog.taskId ?? "—"}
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
                {selectedLog.result !== "done" ? (
                  <Button
                    onClick={() => {
                      const target =
                        selectedLog.direction === "out"
                          ? "publications"
                          : "queue";
                      setSelectedLog(null);
                      onSwitchTab(target);
                    }}
                  >
                    前往核对与重试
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
