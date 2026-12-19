"use client";

import { useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import type { syncDetails } from "@wuliuqi/domain";
import { parseAsInteger, useQueryStates } from "nuqs";
import { useEffect, useMemo, type ReactNode } from "react";
import { CellTooltip } from "@/components/cell-tooltip";
import { DataTable } from "@/components/data-table/data-table";
import { DataTableViewOptions } from "@/components/data-table/data-table-view-options";
import { StatusBadge, SyncResultBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useDataTable } from "@/hooks/use-data-table";
import { requestJson } from "@/lib/client-api";
import type { DataTableFeatures } from "@/lib/data-table-features";
import { errorMessage } from "@/lib/feedback";
import { EMPTY_VALUE, formatDate } from "@/lib/format";
import { syncResultLabel, XIANYU_SYNC_ENDPOINT } from "../constants";
import type { DetailView, SyncRow } from "../sync-actions";
import { SyncRowActions } from "./sync-row-actions";

const emptyLabels: Record<DetailView, string> = {
  alerts: "暂无待处理提醒",
  allAlerts: "暂无站内提醒",
  verifying: "暂无等待闲鱼确认的商品",
  failed: "暂无同步失败的任务",
  queue: "暂无同步任务记录",
};

const writeLabels: Record<string, string> = {
  publish: "上架",
  downShelf: "下架",
  edit: "修改商品",
  sell: "成交下架",
  delete: "删除草稿",
};

function status(row: SyncRow) {
  if (row.kind === "task") return <SyncResultBadge result={row.state} />;
  if (row.kind === "verifying")
    return <StatusBadge tone="info">确认中</StatusBadge>;
  if (row.id.startsWith("urgent/"))
    return <StatusBadge tone="danger">高优先级</StatusBadge>;
  return row.acknowledged ? (
    <StatusBadge tone="neutral">已知悉</StatusBadge>
  ) : (
    <StatusBadge tone="warning">待处理</StatusBadge>
  );
}

function summary(row: SyncRow) {
  if (row.kind === "task")
    return [syncResultLabel(row.source), `尝试 ${row.attempts} 次`, row.message]
      .filter(Boolean)
      .join(" · ");
  if (row.kind === "verifying")
    return [writeLabels[row.action ?? ""] ?? "商品变更", row.title, row.message]
      .filter(Boolean)
      .join(" · ");
  return row.message;
}

function target(row: SyncRow) {
  return (
    row.productId ??
    (row.kind === "task"
      ? "列表扫描"
      : row.id.startsWith("shop/")
        ? "店铺"
        : "系统")
  );
}

export function SyncDetailsTable({
  view,
  viewSelector,
  writeEnabled,
}: {
  view: DetailView;
  viewSelector: ReactNode;
  writeEnabled: boolean;
}) {
  const [{ detailPage: page, detailLimit: limit }, setParams] = useQueryStates(
    {
      detailPage: parseAsInteger.withDefault(1),
      detailLimit: parseAsInteger.withDefault(20),
    },
    { shallow: true },
  );
  const query = useQuery({
    queryKey: ["xianyu", "details", view, page, limit],
    queryFn: () =>
      requestJson<Awaited<ReturnType<typeof syncDetails>>>(
        `${XIANYU_SYNC_ENDPOINT}?view=${view}&page=${page}&limit=${limit}`,
      ),
  });
  const count = query.data?.count ?? 0;
  const pageCount = Math.max(1, Math.ceil(count / limit));
  useEffect(() => {
    if (query.data && page > pageCount)
      void setParams({ detailPage: pageCount });
  }, [query.data, page, pageCount, setParams]);
  const rows = useMemo<SyncRow[]>(() => query.data?.list ?? [], [query.data]);
  const columns = useMemo<ColumnDef<DataTableFeatures, SyncRow>[]>(
    () => [
      {
        id: "updatedAt",
        header: "更新时间",
        meta: { label: "更新时间" },
        size: 152,
        cell: ({ row }) => (
          <span className="text-muted-foreground text-xs tabular-nums">
            {formatDate(row.original.updatedAt)}
          </span>
        ),
      },
      {
        id: "target",
        header: "管家商品编号",
        meta: { label: "管家商品编号" },
        size: 152,
        cell: ({ row }) => (
          <span className="font-mono text-xs">{target(row.original)}</span>
        ),
      },
      {
        id: "status",
        header: "状态",
        meta: { label: "状态" },
        size: 96,
        cell: ({ row }) => status(row.original),
      },
      {
        id: "summary",
        header:
          view === "verifying"
            ? "待确认操作 / 商品"
            : view === "alerts" || view === "allAlerts"
              ? "提醒内容"
              : "任务信息",
        size: 190,
        enableHiding: false,
        cell: ({ row }) => (
          <CellTooltip text={summary(row.original)} className="text-xs" />
        ),
      },
      {
        id: "actions",
        header: () => <div className="text-right">操作</div>,
        size: view === "alerts" || view === "allAlerts" ? 218 : 130,
        enableHiding: false,
        cell: ({ row }) => (
          <SyncRowActions row={row.original} writeEnabled={writeEnabled} />
        ),
      },
    ],
    [view, writeEnabled],
  );
  const { table } = useDataTable({
    data: rows,
    columns,
    pageCount,
    enableSorting: false,
    queryKeys: { page: "detailPage", perPage: "detailLimit" },
    initialState: {
      pagination: { pageIndex: 0, pageSize: 20 },
      columnPinning: { start: [], end: ["actions"] },
    },
    getRowId: (row) => row.id,
  });
  const empty = (
    <div
      role="status"
      className="text-muted-foreground flex flex-col items-center gap-2 px-3 py-10 text-sm whitespace-normal"
    >
      {query.isLoading
        ? "正在加载…"
        : query.isError
          ? errorMessage(query.error, "加载失败")
          : emptyLabels[view]}
      {query.isError && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => void query.refetch()}
        >
          重试
        </Button>
      )}
    </div>
  );
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        {viewSelector}
        <div className="hidden sm:block">
          <DataTableViewOptions table={table} align="end" />
        </div>
      </div>
      <DataTable
        key={writeEnabled ? "writable" : "readonly"}
        className="hidden min-h-0 space-y-2 sm:flex [&_table]:table-fixed"
        table={table}
        totalCount={count}
        pageSizeOptions={[10, 20, 50]}
        emptyState={empty}
        aria-busy={query.isFetching}
      />
      <div className="space-y-3 sm:hidden">
        {!rows.length
          ? empty
          : rows.map((row) => (
              <Card key={row.id} className="py-0 shadow-none">
                <CardContent className="space-y-2 p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {status(row)}
                    <span className="text-muted-foreground">
                      {formatDate(row.updatedAt)}
                    </span>
                  </div>
                  <div className="font-mono">{target(row)}</div>
                  <p className="break-words">{summary(row) || EMPTY_VALUE}</p>
                  <SyncRowActions row={row} writeEnabled={writeEnabled} />
                </CardContent>
              </Card>
            ))}
        {pageCount > 1 && (
          <div className="flex items-center justify-between gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={page <= 1}
              onClick={() => void setParams({ detailPage: page - 1 })}
            >
              上一页
            </Button>
            <span className="text-xs">
              第 {page} / {pageCount} 页
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={page >= pageCount}
              onClick={() => void setParams({ detailPage: page + 1 })}
            >
              下一页
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
