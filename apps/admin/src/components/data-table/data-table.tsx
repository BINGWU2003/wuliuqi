"use client";

import {
  type Cell,
  type ColumnPinningPosition,
  FlexRender,
  type Header,
  type ReactTable,
  type Row,
  type RowData,
  Subscribe,
} from "@tanstack/react-table";
import { cn, scrollPageToTop } from "@/lib/utils";
import * as React from "react";

import type { DataTableFeatures } from "@/lib/data-table-features";

import {
  getAriaSort,
  getColumnPinningStyle,
  getColumnSizingStyle,
  getVisibleSelectedRows,
} from "@/lib/data-table-utils";
import { DataTablePagination } from "@/components/data-table/data-table-pagination";
import { Icons } from "@/components/icons";
import { useDirection } from "@/components/ui/direction";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface DataTableProps<
  TData extends RowData,
> extends React.ComponentProps<"div"> {
  table: ReactTable<DataTableFeatures, TData, unknown>;
  actionBar?: React.ReactNode;
  emptyState?: React.ReactNode;
  showPagination?: boolean;
  pageSizeOptions?: number[];
  totalCount?: number;
}

export function DataTable<TData extends RowData>({
  table,
  actionBar,
  emptyState,
  showPagination = true,
  pageSizeOptions,
  totalCount,
  children,
  className,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  ...props
}: DataTableProps<TData>) {
  const dir = useDirection();
  const scrollContainerRef = React.useRef<HTMLDivElement>(null);

  return (
    <div
      data-slot="data-table"
      dir={dir}
      className={cn("flex flex-1 flex-col space-y-4", className)}
      {...props}
    >
      <DataTableScrollReset table={table} containerRef={scrollContainerRef} />
      {children}
      {/* Local layout patch: table fills the remaining page height and scrolls on both axes */}
      <div className="relative flex flex-1">
        <div
          ref={scrollContainerRef}
          className="absolute inset-0 isolate flex overflow-hidden rounded-lg border"
        >
          {/* ui/table's overflow-x wrapper would trap the sticky header; let ScrollArea own both axes */}
          <ScrollArea className="h-full w-full [&_[data-slot=table-container]]:overflow-visible">
            <DataTableLayout
              table={table}
              aria-label={ariaLabel}
              aria-labelledby={ariaLabelledBy}
            >
              <DataTableHeader table={table} />
              <DataTableBody table={table} emptyState={emptyState} />
            </DataTableLayout>
            <ScrollBar orientation="horizontal" />
          </ScrollArea>
        </div>
      </div>
      {showPagination || actionBar ? (
        <div className="flex flex-col gap-2.5">
          {showPagination ? (
            <DataTablePagination
              table={table}
              pageSizeOptions={pageSizeOptions}
              totalCount={totalCount}
            />
          ) : null}
          {actionBar ? (
            <DataTableActionBar table={table} actionBar={actionBar} />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

interface DataTableLayoutProps<TData extends RowData> extends Pick<
  React.ComponentProps<"table">,
  "aria-label" | "aria-labelledby"
> {
  table: ReactTable<DataTableFeatures, TData, unknown>;
  children: React.ReactNode;
}

function DataTableLayout<TData extends RowData>({
  table,
  children,
  ...props
}: DataTableLayoutProps<TData>) {
  return (
    <table.Subscribe
      selector={(state) => ({
        columnOrder: state.columnOrder,
        columnPinning: state.columnPinning,
        columnSizing: state.columnSizing,
        columnVisibility: state.columnVisibility,
      })}
    >
      {() => (
        <Table style={getColumnSizingStyle(table)} {...props}>
          {children}
        </Table>
      )}
    </table.Subscribe>
  );
}

interface DataTableHeaderProps<TData extends RowData> {
  table: ReactTable<DataTableFeatures, TData, unknown>;
}

function DataTableHeader<TData extends RowData>({
  table,
}: DataTableHeaderProps<TData>) {
  return (
    <table.Subscribe
      selector={(state) => ({
        columnOrder: state.columnOrder,
        columnPinning: state.columnPinning,
        columnVisibility: state.columnVisibility,
      })}
    >
      {() => (
        // z-30 keeps the sticky header above pinned body cells (z-20) while scrolling
        <TableHeader className="sticky top-0 z-30 bg-muted">
          {table.getHeaderGroups().map((headerGroup) => (
            <TableRow key={headerGroup.id} className="group/row">
              {headerGroup.headers.map((header) => (
                <DataTableHeadCell
                  key={header.id}
                  header={header}
                  pinned={header.column.getIsPinned()}
                />
              ))}
            </TableRow>
          ))}
        </TableHeader>
      )}
    </table.Subscribe>
  );
}

interface DataTableHeadCellProps<TData extends RowData> {
  header: Header<DataTableFeatures, TData>;
  pinned: ColumnPinningPosition;
}

function DataTableHeadCell<TData extends RowData>({
  header,
  pinned,
}: DataTableHeadCellProps<TData>) {
  return (
    <Subscribe
      source={header.column.table.atoms.sorting}
      selector={(sorting) => getAriaSort(sorting, header.column.id)}
    >
      {(ariaSort) => (
        <TableHead
          aria-sort={ariaSort}
          colSpan={header.colSpan}
          className={cn("overflow-hidden", pinned && "bg-muted")}
          style={getColumnPinningStyle(header.column)}
        >
          {header.isPlaceholder ? null : <FlexRender header={header} />}
        </TableHead>
      )}
    </Subscribe>
  );
}

interface DataTableBodyProps<TData extends RowData> {
  table: ReactTable<DataTableFeatures, TData, unknown>;
  emptyState?: React.ReactNode;
}

function DataTableBody<TData extends RowData>({
  table,
  emptyState,
}: DataTableBodyProps<TData>) {
  const rows = table.getRowModel().rows;

  if (!rows.length) {
    return (
      <Subscribe source={table.atoms.columnVisibility}>
        {() => (
          <TableBody>
            <TableRow className="hover:bg-transparent">
              <TableCell
                colSpan={table.getVisibleLeafColumns().length || 1}
                className="p-0 text-center"
              >
                {emptyState ?? (
                  <Empty className="border-0 py-12">
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        <Icons.search />
                      </EmptyMedia>
                      <EmptyTitle>暂无数据</EmptyTitle>
                      <EmptyDescription>
                        当前没有可展示的记录。
                      </EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                )}
              </TableCell>
            </TableRow>
          </TableBody>
        )}
      </Subscribe>
    );
  }

  return (
    <TableBody>
      {rows.map((row) => (
        <DataTableRow key={row.id} row={row} />
      ))}
    </TableBody>
  );
}

interface DataTableRowProps<TData extends RowData> {
  row: Row<DataTableFeatures, TData>;
}

const DataTableRow = React.memo(DataTableRowImpl) as typeof DataTableRowImpl;

function DataTableRowImpl<TData extends RowData>({
  row,
}: DataTableRowProps<TData>) {
  return (
    <Subscribe
      source={row.table.store}
      selector={(state) => ({
        columnOrder: state.columnOrder,
        columnPinning: state.columnPinning,
        columnVisibility: state.columnVisibility,
        isSelected: state.rowSelection[row.id] === true,
      })}
    >
      {({ isSelected }) => (
        <TableRow
          data-state={isSelected ? "selected" : undefined}
          className="group/row"
        >
          {row.getVisibleCells().map((cell) => (
            <DataTableCell
              key={cell.id}
              cell={cell}
              pinned={cell.column.getIsPinned()}
            />
          ))}
        </TableRow>
      )}
    </Subscribe>
  );
}

interface DataTableCellProps<TData extends RowData> {
  cell: Cell<DataTableFeatures, TData>;
  pinned: ColumnPinningPosition;
}

const DataTableCell = React.memo(DataTableCellImpl) as typeof DataTableCellImpl;

function DataTableCellImpl<TData extends RowData>({
  cell,
  pinned,
}: DataTableCellProps<TData>) {
  return (
    <TableCell
      className={getCellClassName(pinned)}
      style={getColumnPinningStyle(cell.column)}
    >
      <FlexRender cell={cell} />
    </TableCell>
  );
}

interface DataTableActionBarProps<TData extends RowData> {
  table: ReactTable<DataTableFeatures, TData, unknown>;
  actionBar: React.ReactNode;
}

function DataTableActionBar<TData extends RowData>({
  table,
  actionBar,
}: DataTableActionBarProps<TData>) {
  return (
    <table.Subscribe selector={() => getVisibleSelectedRows(table).length > 0}>
      {(hasVisibleSelectedRows) => (hasVisibleSelectedRows ? actionBar : null)}
    </table.Subscribe>
  );
}

function DataTableScrollReset<TData extends RowData>({
  table,
  containerRef,
}: {
  table: ReactTable<DataTableFeatures, TData, unknown>;
  containerRef: React.RefObject<HTMLDivElement | null>;
}) {
  return (
    <table.Subscribe
      selector={(state) => ({
        pageIndex: state.pagination.pageIndex,
        pageSize: state.pagination.pageSize,
      })}
    >
      {({ pageIndex, pageSize }) => (
        <DataTableScrollResetEffect
          pageIndex={pageIndex}
          pageSize={pageSize}
          containerRef={containerRef}
        />
      )}
    </table.Subscribe>
  );
}

function DataTableScrollResetEffect({
  pageIndex,
  pageSize,
  containerRef,
}: {
  pageIndex: number;
  pageSize: number;
  containerRef: React.RefObject<HTMLDivElement | null>;
}) {
  const prevRef = React.useRef({ pageIndex, pageSize });

  React.useEffect(() => {
    if (
      prevRef.current.pageIndex === pageIndex &&
      prevRef.current.pageSize === pageSize
    ) {
      return;
    }
    prevRef.current = { pageIndex, pageSize };
    const viewport = containerRef.current?.querySelector<HTMLElement>(
      '[data-slot="scroll-area-viewport"]',
    );
    if (viewport && viewport.scrollTop > 0) {
      viewport.scrollTo({ top: 0, behavior: "smooth" });
    }
    scrollPageToTop();
  }, [pageIndex, pageSize, containerRef]);

  return null;
}

function getCellClassName(pinned: ColumnPinningPosition) {
  return pinned
    ? "overflow-hidden bg-background transition-colors group-hover/row:bg-[color-mix(in_srgb,var(--muted)_50%,var(--background))] group-has-aria-expanded/row:bg-[color-mix(in_srgb,var(--muted)_50%,var(--background))] group-data-[state=selected]/row:bg-muted"
    : "overflow-hidden";
}
