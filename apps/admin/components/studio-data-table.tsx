"use client";

import { Skeleton } from "@wuliuqi/ui/components/skeleton";
import { Spinner } from "@wuliuqi/ui/components/spinner";
import { cn } from "@wuliuqi/ui/lib/utils";
import type { ReactNode } from "react";
import type { TableDensity } from "@/components/studio-primitives";

export type StudioColumn<T> = {
  key: string;
  title: ReactNode;
  width?: number | string;
  align?: "left" | "center" | "right";
  fixed?: "right";
  className?: string;
  headerClassName?: string;
  render: (record: T, index: number) => ReactNode;
};

type StudioDataTableProps<T> = {
  columns: StudioColumn<T>[];
  data: T[];
  rowKey: (record: T) => string | number;
  density?: TableDensity;
  loading?: boolean;
  initialLoading?: boolean;
  skeletonRows?: number;
  emptyText?: ReactNode;
  minWidth?: number;
  maxHeightClassName?: string;
  className?: string;
  rowClassName?: (record: T) => string | undefined;
};

export function StudioDataTable<T>({
  columns,
  data,
  rowKey,
  density = "compact",
  loading = false,
  initialLoading = false,
  skeletonRows = 10,
  emptyText = "暂无数据",
  minWidth,
  maxHeightClassName = "max-h-[calc(100vh-300px)] min-h-[380px]",
  className,
  rowClassName,
}: StudioDataTableProps<T>) {
  const cellPad =
    density === "compact" ? "px-3 py-2 text-[13px]" : "px-3 py-3 text-[13px]";
  const headPad =
    density === "compact" ? "h-9 px-3 text-[11px]" : "h-10 px-3 text-[11px]";

  return (
    <div className={cn("relative min-w-0 bg-card", className)}>
      {loading && !initialLoading ? (
        <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center bg-background/45 backdrop-blur-[1px]">
          <div className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground shadow-sm">
            <Spinner className="size-3.5" />
            <span>加载中...</span>
          </div>
        </div>
      ) : null}

      <div
        className={cn(
          "studio-scrollbar w-full overflow-auto",
          maxHeightClassName,
        )}
      >
        <table
          className="w-full border-separate border-spacing-0 text-left"
          style={minWidth ? { minWidth } : undefined}
        >
          <thead>
            <tr>
              {columns.map((col) => {
                const isFixedRight = col.fixed === "right";
                const alignClass =
                  col.align === "right"
                    ? "text-right"
                    : col.align === "center"
                      ? "text-center"
                      : "text-left";

                return (
                  <th
                    className={cn(
                      "sticky top-0 z-20 border-b border-border bg-surface-subtle font-medium whitespace-nowrap text-muted-foreground",
                      headPad,
                      alignClass,
                      isFixedRight &&
                        "right-0 z-30 shadow-[-1px_0_0_var(--border),-8px_0_12px_-10px_rgba(0,0,0,0.35)]",
                      col.headerClassName,
                    )}
                    key={col.key}
                    style={
                      col.width !== undefined
                        ? { width: col.width, minWidth: col.width }
                        : undefined
                    }
                  >
                    {col.title}
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody>
            {initialLoading ? (
              Array.from({ length: skeletonRows }).map((_, rowIndex) => (
                <tr key={`skeleton-${rowIndex}`}>
                  {columns.map((col) => {
                    const isFixedRight = col.fixed === "right";
                    return (
                      <td
                        className={cn(
                          "border-b border-border/70 bg-card align-middle whitespace-nowrap",
                          cellPad,
                          isFixedRight &&
                            "sticky right-0 z-10 shadow-[-1px_0_0_var(--border),-8px_0_12px_-10px_rgba(0,0,0,0.28)]",
                        )}
                        key={col.key}
                      >
                        <Skeleton className="h-4 w-full max-w-[120px]" />
                      </td>
                    );
                  })}
                </tr>
              ))
            ) : data.length === 0 ? (
              <tr>
                <td
                  className="px-6 py-16 text-center text-xs text-muted-foreground"
                  colSpan={columns.length}
                >
                  {emptyText}
                </td>
              </tr>
            ) : (
              data.map((record, index) => (
                <tr
                  className={cn(
                    "group/row transition-colors hover:bg-surface-hover/70",
                    rowClassName?.(record),
                  )}
                  key={rowKey(record)}
                >
                  {columns.map((col) => {
                    const isFixedRight = col.fixed === "right";
                    const alignClass =
                      col.align === "right"
                        ? "text-right"
                        : col.align === "center"
                          ? "text-center"
                          : "text-left";

                    return (
                      <td
                        className={cn(
                          "border-b border-border/70 align-middle whitespace-nowrap text-card-foreground",
                          cellPad,
                          alignClass,
                          isFixedRight &&
                            "sticky right-0 z-10 bg-card transition-colors group-hover/row:bg-surface-hover shadow-[-1px_0_0_var(--border),-8px_0_12px_-10px_rgba(0,0,0,0.28)]",
                          col.className,
                        )}
                        key={col.key}
                        style={
                          col.width !== undefined
                            ? { width: col.width, maxWidth: col.width }
                            : undefined
                        }
                      >
                        {col.render(record, index)}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
