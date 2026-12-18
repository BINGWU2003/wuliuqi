"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import type { stageListings, syncDashboard } from "@wuliuqi/domain";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { parseAsInteger, useQueryStates } from "nuqs";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { CellTooltip } from "@/components/cell-tooltip";
import { DataTable } from "@/components/data-table/data-table";
import { DataTableSkeleton } from "@/components/data-table/data-table-skeleton";
import { DataTableViewOptions } from "@/components/data-table/data-table-view-options";
import { Icons } from "@/components/icons";
import { ImageLightbox } from "@/components/image-lightbox";
import PageContainer from "@/components/layout/page-container";
import { AlertModal } from "@/components/modal/alert-modal";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { LoadingButton } from "@/components/ui/loading-button";
import { Progress } from "@/components/ui/progress";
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
  XIANYU_ENDPOINT,
  XIANYU_PRODUCT_SOURCE_LABELS,
  XIANYU_PRODUCT_STATUS_LABELS,
  XIANYU_STAGED_STATE_LABELS,
  XIANYU_SYNC_ENDPOINT,
} from "@/features/xianyu/constants";
import { useDataTable } from "@/hooks/use-data-table";
import { requestJson } from "@/lib/client-api";
import type { DataTableFeatures } from "@/lib/data-table-features";
import { errorMessage } from "@/lib/feedback";
import { formatDate, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { catalog, preview } from "@/lib/xianyu";
import {
  importCatalog,
  type BatchItem,
  type BatchProgress,
} from "@/lib/xianyu-batch";
import { XianyuSyncSettingsSheet } from "./xianyu-sync-settings-sheet";

type CatalogResult = Awaited<ReturnType<typeof catalog>>;
type CatalogProduct = CatalogResult["list"][number];
type CatalogResponse = {
  view: "catalog";
  result: CatalogResult;
};
type ProductDetailPreview = Awaited<ReturnType<typeof preview>>;
type SyncDashboardData = Awaited<ReturnType<typeof syncDashboard>>;

const PAGE_SIZE = 20;

export function XianyuShopsView() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [params, setParams] = useQueryStates(
    {
      page: parseAsInteger.withDefault(1),
    },
    { shallow: true },
  );

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [batchDialogOpen, setBatchDialogOpen] = useState(false);
  const [batch, setBatch] = useState<BatchProgress>();
  const [batchRunning, setBatchRunning] = useState(false);
  const [failuresOpen, setFailuresOpen] = useState(false);
  const stopRef = useRef(false);

  const [detailProductId, setDetailProductId] = useState<string | null>(null);
  const [templateJsonOpen, setTemplateJsonOpen] = useState(false);
  const [confirmTemplate, setConfirmTemplate] = useState<{
    productId: string;
    shopId: string;
    shopName: string;
    updated: number;
  } | null>(null);
  const [lightbox, setLightbox] = useState<{
    images: string[];
    index: number;
  } | null>(null);

  useEffect(
    () => () => {
      stopRef.current = true;
    },
    [],
  );

  const catalogQuery = useQuery({
    queryKey: ["xianyu", "catalog", params.page],
    queryFn: () =>
      requestJson<CatalogResponse>(
        `${XIANYU_ENDPOINT}?view=catalog&page=${params.page}`,
      ),
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });

  const syncSummaryQuery = useQuery({
    queryKey: ["xianyu", "sync"],
    queryFn: () => requestJson<SyncDashboardData>(XIANYU_SYNC_ENDPOINT),
    staleTime: 30_000,
  });

  const detailQuery = useQuery({
    queryKey: ["xianyu", "detail", detailProductId],
    queryFn: () =>
      requestJson<ProductDetailPreview>(
        `${XIANYU_ENDPOINT}?view=detail&productId=${detailProductId}`,
      ),
    enabled: Boolean(detailProductId),
    staleTime: 30_000,
  });

  const templateMutation = useMutation({
    mutationFn: (payload: {
      productId: string;
      shopId: string;
      updated: number;
    }) =>
      requestJson(XIANYU_ENDPOINT, {
        method: "POST",
        body: JSON.stringify({ action: "template", ...payload }),
      }),
    onSuccess: () => {
      const shopName = confirmTemplate?.shopName ?? "该店铺";
      setConfirmTemplate(null);
      toast.success(`已保存「${shopName}」的发布模板`);
      void queryClient.invalidateQueries({ queryKey: ["xianyu", "catalog"] });
    },
    onError: (err) => toast.error(errorMessage(err, "保存发布模板失败")),
  });

  const stageMutation = useMutation({
    mutationFn: (detail: ProductDetailPreview) =>
      requestJson<Awaited<ReturnType<typeof stageListings>>>(XIANYU_ENDPOINT, {
        method: "POST",
        body: JSON.stringify({
          action: "stage",
          productId: detail.productId,
          updated: detail.updated,
        }),
      }),
    onSuccess: (records) => {
      for (const row of records) {
        toast.success(
          [
            row.serialNumber,
            XIANYU_STAGED_STATE_LABELS[row.state] ?? row.state,
            row.differences.join("、"),
          ]
            .filter(Boolean)
            .join(" · "),
        );
      }
      setDetailProductId(null);
      void queryClient.invalidateQueries({ queryKey: ["xianyu"] });
      router.push("/dashboard/xianyu");
    },
    onError: (err) => toast.error(errorMessage(err, "加入待审核失败")),
  });

  async function startBatchImport(retry?: BatchItem[]) {
    stopRef.current = false;
    setBatchDialogOpen(false);
    setBatchRunning(true);
    setBatch(undefined);
    setFailuresOpen(false);
    try {
      const result = await importCatalog(
        (p) =>
          retry
            ? Promise.resolve({
                list: retry.slice((p - 1) * 100, p * 100),
                count: retry.length,
              })
            : requestJson(`${XIANYU_ENDPOINT}?view=batch&page=${p}`),
        async (item) => {
          const rows = await requestJson<
            Awaited<ReturnType<typeof stageListings>>
          >(XIANYU_ENDPOINT, {
            method: "POST",
            body: JSON.stringify({
              action: "stage",
              productId: item.product_id,
              updated: item.update_time,
            }),
          });
          return rows.some((row) => row.state === "conflict");
        },
        setBatch,
        () => stopRef.current,
      );
      void queryClient.invalidateQueries({ queryKey: ["xianyu", "local"] });
      if (!stopRef.current && !result.partial && !result.failures.length) {
        toast.success("批量导入完成，请前往「待审核商品」核对");
      }
    } catch (err) {
      toast.error(errorMessage(err, "批量导入失败"));
    } finally {
      setBatchRunning(false);
    }
  }

  const catalogResult = catalogQuery.data?.result;
  const shops = useMemo(
    () => catalogResult?.shops ?? [],
    [catalogResult?.shops],
  );
  const products = useMemo(
    () => catalogResult?.list ?? [],
    [catalogResult?.list],
  );
  const total = catalogResult?.count ?? 0;
  const pageCount = Math.min(100, Math.max(1, Math.ceil(total / PAGE_SIZE)));

  const columns = useMemo<ColumnDef<DataTableFeatures, CatalogProduct>[]>(
    () => [
      {
        id: "title",
        accessorKey: "title",
        header: "商品信息",
        size: 320,
        enableSorting: false,
        enableHiding: false,
        meta: { label: "商品信息" },
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="min-w-0 space-y-1">
              <button
                type="button"
                className="hover:text-primary block max-w-72 truncate text-left font-medium transition-colors"
                onClick={() => {
                  setTemplateJsonOpen(false);
                  setDetailProductId(item.product_id);
                }}
              >
                <CellTooltip text={item.title} />
              </button>
              <div className="text-muted-foreground font-mono text-xs">
                管家 ID {item.product_id}
              </div>
            </div>
          );
        },
      },
      {
        id: "price",
        accessorKey: "price",
        header: "售价",
        size: 100,
        enableSorting: false,
        meta: { label: "售价" },
        cell: ({ row }) => (
          <span className="font-mono font-medium tabular-nums">
            {formatPrice(row.original.price / 100)}
          </span>
        ),
      },
      {
        id: "status",
        accessorKey: "product_status",
        header: "状态",
        size: 108,
        enableSorting: false,
        meta: { label: "状态" },
        cell: ({ row }) => (
          <Badge variant="secondary">
            {XIANYU_PRODUCT_STATUS_LABELS[row.original.product_status] ??
              "未知状态"}
          </Badge>
        ),
      },
      {
        id: "source",
        accessorKey: "source",
        header: "来源",
        size: 104,
        enableSorting: false,
        meta: { label: "来源" },
        cell: ({ row }) => (
          <span className="text-muted-foreground text-sm">
            {XIANYU_PRODUCT_SOURCE_LABELS[row.original.source] ?? "其他来源"}
          </span>
        ),
      },
      {
        id: "stock",
        accessorKey: "stock",
        header: "库存",
        size: 72,
        enableSorting: false,
        meta: { label: "库存" },
        cell: ({ row }) => (
          <span className="tabular-nums">{row.original.stock}</span>
        ),
      },
      {
        id: "updatedAt",
        accessorKey: "update_time",
        header: "更新时间",
        size: 152,
        enableSorting: false,
        meta: { label: "更新时间" },
        cell: ({ row }) => (
          <span className="text-muted-foreground text-xs tabular-nums">
            {formatDate(
              new Date(row.original.update_time * 1000).toISOString(),
            )}
          </span>
        ),
      },
      {
        id: "actions",
        header: "操作",
        size: 112,
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => (
          <div className="flex justify-end">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setTemplateJsonOpen(false);
                setDetailProductId(row.original.product_id);
              }}
            >
              查看详情
            </Button>
          </div>
        ),
      },
    ],
    [],
  );

  const { table } = useDataTable({
    data: products,
    columns,
    pageCount,
    shallow: true,
    initialState: {
      pagination: { pageIndex: params.page - 1, pageSize: PAGE_SIZE },
      columnPinning: { start: [], end: ["actions"] },
    },
    getRowId: (row) => row.product_id,
  });

  const batchPercent =
    batch && batch.total > 0
      ? Math.round((batch.processed / batch.total) * 100)
      : 0;
  const syncEnabled = syncSummaryQuery.data?.options.enabled;
  const detail = detailQuery.data;

  const emptyState = (
    <Empty className="border-0 py-12">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icons.product />
        </EmptyMedia>
        <EmptyTitle>暂无闲鱼商品</EmptyTitle>
        <EmptyDescription>
          闲鱼管家当前没有可展示的商品记录，可稍后点击刷新重试。
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );

  return (
    <PageContainer
      pageTitle="店铺管理"
      pageDescription="管理已授权闲鱼店铺、配置发布模板与同步策略，并浏览或批量导入管家商品。"
      pageHeaderAction={
        <>
          <Button variant="outline" onClick={() => setSettingsOpen(true)}>
            <Icons.settings className="size-4" />
            同步设置
            {syncEnabled !== undefined ? (
              <Badge
                variant={syncEnabled ? "default" : "secondary"}
                className="ml-1 h-4 px-1.5 text-[10px]"
              >
                {syncEnabled ? "已开启" : "已暂停"}
              </Badge>
            ) : null}
          </Button>
          {batchRunning ? (
            <Button
              variant="destructive"
              onClick={() => {
                stopRef.current = true;
              }}
            >
              <Icons.close className="size-4" />
              停止导入
            </Button>
          ) : (
            <Button
              disabled={total === 0}
              onClick={() => setBatchDialogOpen(true)}
            >
              <Icons.download className="size-4" />
              批量导入
            </Button>
          )}
          <Button
            size="icon"
            variant="outline"
            aria-label="刷新店铺与商品"
            disabled={catalogQuery.isFetching}
            onClick={() => void catalogQuery.refetch()}
          >
            <Icons.refresh
              className={cn(
                "size-4",
                catalogQuery.isFetching && "animate-spin",
              )}
            />
          </Button>
        </>
      }
    >
      <div className="flex flex-1 flex-col gap-5">
        {catalogQuery.isError ? (
          <Alert variant="destructive">
            <Icons.alertCircle className="size-4" />
            <AlertDescription>
              {errorMessage(catalogQuery.error, "加载闲鱼店铺与商品目录失败")}
            </AlertDescription>
          </Alert>
        ) : null}

        {/* Active / Recent Batch Import Progress Banner */}
        {batch ? (
          <Card className="shadow-none">
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">
                    {batchRunning ? "正在批量导入闲鱼商品…" : "批量导入结果"}
                  </CardTitle>
                  <CardDescription className="mt-1 tabular-nums">
                    已处理 {batch.processed} / {batch.total} · 待核对{" "}
                    {batch.conflicts} · 失败 {batch.failures.length}
                    {!batchRunning && batch.processed < batch.total
                      ? " · 已提前停止"
                      : ""}
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  {!batchRunning && batch.failures.length > 0 ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void startBatchImport(
                          batch.failures.map((item) => item.item),
                        )
                      }
                    >
                      重试失败项
                    </Button>
                  ) : null}
                  {!batchRunning ? (
                    <>
                      <Link
                        href="/dashboard/xianyu"
                        className={cn(
                          buttonVariants({ size: "sm", variant: "outline" }),
                        )}
                      >
                        前往待审核商品
                      </Link>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label="关闭导入进度"
                        onClick={() => setBatch(undefined)}
                      >
                        <Icons.close className="size-4" />
                      </Button>
                    </>
                  ) : null}
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <Progress value={batchPercent} />
              {batch.failures.length > 0 ? (
                <Collapsible open={failuresOpen} onOpenChange={setFailuresOpen}>
                  <CollapsibleTrigger
                    render={
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive h-7 px-2 text-xs"
                      />
                    }
                  >
                    <Icons.chevronRight
                      className={cn(
                        "size-3.5 transition-transform",
                        failuresOpen && "rotate-90",
                      )}
                    />
                    查看失败项（{batch.failures.length}）
                  </CollapsibleTrigger>
                  <CollapsibleContent className="mt-2">
                    <div className="border-border bg-muted/30 max-h-40 space-y-1 overflow-y-auto rounded-lg border p-3 text-xs">
                      {batch.failures.map(({ item, message }) => (
                        <p key={item.product_id} className="text-destructive">
                          <span className="font-mono">{item.product_id}</span> ·{" "}
                          {message}
                        </p>
                      ))}
                    </div>
                  </CollapsibleContent>
                </Collapsible>
              ) : null}
            </CardContent>
          </Card>
        ) : null}

        {/* Authorized Shops Grid */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium">
              已授权店铺{shops.length > 0 ? `（${shops.length}）` : ""}
            </h2>
            <span className="text-muted-foreground text-xs">
              在下方商品详情中可设置对应店铺的发布模板
            </span>
          </div>

          {catalogQuery.isLoading ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 3 }).map((_, index) => (
                <Card key={index} className="py-0 shadow-none">
                  <CardContent className="flex items-center gap-3 p-4">
                    <Skeleton className="size-9 rounded-lg" />
                    <div className="flex-1 space-y-1.5">
                      <Skeleton className="h-4 w-28" />
                      <Skeleton className="h-3.5 w-36" />
                    </div>
                    <Skeleton className="h-5 w-16 rounded-full" />
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : shops.length === 0 ? (
            <Empty className="border py-6">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Icons.store />
                </EmptyMedia>
                <EmptyTitle>暂无授权店铺</EmptyTitle>
                <EmptyDescription>
                  请先在闲鱼管家完成店铺授权，授权后即可同步商品与发布模板。
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {shops.map((shop) => (
                <Card key={shop.id} className="py-0 shadow-none">
                  <CardContent className="flex items-center gap-3 p-4">
                    <div className="bg-muted text-foreground flex size-9 shrink-0 items-center justify-center rounded-lg">
                      <Icons.store className="size-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">
                        {shop.name}
                      </div>
                      <div className="text-muted-foreground mt-0.5 truncate font-mono text-xs">
                        {shop.template
                          ? `发布模板 ${shop.template}`
                          : "未设置发布模板"}
                      </div>
                    </div>
                    <Badge variant={shop.valid ? "secondary" : "destructive"}>
                      {shop.valid ? "授权有效" : "授权失效"}
                    </Badge>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </section>

        {/* Catalog Products Section */}
        <section className="flex flex-1 flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-medium">
              闲鱼管家商品目录
              {total > 0 ? (
                <span className="text-muted-foreground ml-1.5 font-normal tabular-nums">
                  （共 {total} 件）
                </span>
              ) : null}
            </h2>
            <div className="hidden sm:block">
              <DataTableViewOptions table={table} align="end" />
            </div>
          </div>

          {/* Desktop DataTable */}
          <div className="hidden min-h-[480px] flex-1 flex-col sm:flex">
            {catalogQuery.isLoading ? (
              <DataTableSkeleton
                columnCount={7}
                rowCount={8}
                withViewOptions={false}
                withPagination
                cellWidths={[
                  "320px",
                  "100px",
                  "108px",
                  "104px",
                  "72px",
                  "152px",
                  "112px",
                ]}
              />
            ) : (
              <DataTable
                table={table}
                emptyState={emptyState}
                pageSizeOptions={[PAGE_SIZE]}
                aria-busy={
                  catalogQuery.isPlaceholderData ||
                  catalogQuery.isFetching ||
                  undefined
                }
                className={cn(
                  "transition-opacity",
                  (catalogQuery.isPlaceholderData || catalogQuery.isFetching) &&
                    "opacity-60 delay-150",
                )}
              />
            )}
          </div>

          {/* Mobile Cards */}
          <div
            aria-busy={
              catalogQuery.isPlaceholderData ||
              catalogQuery.isFetching ||
              undefined
            }
            className={cn(
              "space-y-3 transition-opacity sm:hidden",
              !catalogQuery.isLoading &&
                (catalogQuery.isPlaceholderData || catalogQuery.isFetching) &&
                "opacity-60 delay-150",
            )}
          >
            {catalogQuery.isLoading ? (
              Array.from({ length: 4 }).map((_, index) => (
                <Card key={index} className="py-0 shadow-none">
                  <CardContent className="space-y-2.5 p-4">
                    <Skeleton className="h-4 w-4/5" />
                    <div className="flex gap-2">
                      <Skeleton className="h-4 w-16" />
                      <Skeleton className="h-5 w-14 rounded-full" />
                      <Skeleton className="h-4 w-14" />
                    </div>
                    <Skeleton className="h-8 w-full rounded-md" />
                  </CardContent>
                </Card>
              ))
            ) : products.length === 0 ? (
              <div className="border-border rounded-xl border">
                {emptyState}
              </div>
            ) : (
              products.map((item) => (
                <Card key={item.product_id} className="py-0 shadow-none">
                  <CardContent className="space-y-2.5 p-4">
                    <div className="text-sm font-medium break-words">
                      {item.title}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <strong className="font-mono text-sm">
                        {formatPrice(item.price / 100)}
                      </strong>
                      <Badge variant="secondary">
                        {XIANYU_PRODUCT_STATUS_LABELS[item.product_status] ??
                          "未知"}
                      </Badge>
                      <span className="text-muted-foreground">
                        {XIANYU_PRODUCT_SOURCE_LABELS[item.source] ?? "其他"}
                      </span>
                      <span className="text-muted-foreground">
                        库存 {item.stock}
                      </span>
                    </div>
                    <div className="text-muted-foreground flex items-center justify-between text-xs">
                      <span className="font-mono">管家 {item.product_id}</span>
                      <span>
                        {formatDate(
                          new Date(item.update_time * 1000).toISOString(),
                        )}
                      </span>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      className="w-full"
                      onClick={() => {
                        setTemplateJsonOpen(false);
                        setDetailProductId(item.product_id);
                      }}
                    >
                      查看详情与模板
                    </Button>
                  </CardContent>
                </Card>
              ))
            )}

            {pageCount > 1 ? (
              <div className="flex items-center justify-between pt-2 text-sm">
                <span className="text-muted-foreground tabular-nums">
                  第 {params.page} / {pageCount} 页
                </span>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={params.page <= 1 || catalogQuery.isFetching}
                    onClick={() => void setParams({ page: params.page - 1 })}
                  >
                    上一页
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={
                      params.page >= pageCount || catalogQuery.isFetching
                    }
                    onClick={() => void setParams({ page: params.page + 1 })}
                  >
                    下一页
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        </section>
      </div>

      {/* Sync Settings Sheet */}
      <XianyuSyncSettingsSheet
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
      />

      {/* Batch Import Confirm Dialog */}
      <Dialog open={batchDialogOpen} onOpenChange={setBatchDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>批量扫描与导入闲鱼商品</DialogTitle>
            <DialogDescription>
              将扫描近六个月修改的管家商品（最多 10,000
              件），仅导入至「待审核商品」列表，不会自动在商城上架。
            </DialogDescription>
          </DialogHeader>
          <div className="bg-muted/40 border-border space-y-1.5 rounded-lg border p-3.5 text-xs">
            <p className="font-medium">导入说明</p>
            <p className="text-muted-foreground">
              · 导入过程中可随时点击页头「停止导入」中断。
            </p>
            <p className="text-muted-foreground">
              · 若部分商品导入失败，可在进度栏查看失败原因并一键重试。
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBatchDialogOpen(false)}>
              取消
            </Button>
            <Button onClick={() => void startBatchImport()}>
              开始批量导入
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Product Detail & Template Sheet */}
      <Sheet
        open={Boolean(detailProductId)}
        onOpenChange={(open) => {
          if (!open) setDetailProductId(null);
        }}
      >
        <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-xl">
          <SheetHeader className="border-border border-b px-6 py-4">
            <SheetTitle>管家商品详情</SheetTitle>
            <SheetDescription className="font-mono text-xs">
              管家 ID {detailProductId ?? ""}
            </SheetDescription>
          </SheetHeader>

          <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5 text-sm">
            {detailQuery.isLoading ? (
              <div
                role="status"
                aria-label="商品详情加载中"
                className="space-y-4"
              >
                <Skeleton className="h-24 w-full rounded-lg" />
                <div className="grid grid-cols-4 gap-2">
                  {Array.from({ length: 4 }).map((_, idx) => (
                    <Skeleton
                      key={idx}
                      className="aspect-square w-full rounded-lg"
                    />
                  ))}
                </div>
                <Skeleton className="h-32 w-full rounded-lg" />
              </div>
            ) : detailQuery.isError ? (
              <Alert variant="destructive">
                <Icons.alertCircle className="size-4" />
                <AlertDescription>
                  {errorMessage(detailQuery.error, "加载管家商品详情失败")}
                </AlertDescription>
              </Alert>
            ) : detail ? (
              <>
                {detail.profile ? (
                  <Collapsible
                    open={templateJsonOpen}
                    onOpenChange={setTemplateJsonOpen}
                  >
                    <div className="border-border rounded-lg border">
                      <CollapsibleTrigger
                        render={
                          <button
                            type="button"
                            className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-medium"
                          />
                        }
                      >
                        <span>发布模板参数预览</span>
                        <Icons.chevronDown
                          className={cn(
                            "text-muted-foreground size-4 transition-transform",
                            templateJsonOpen && "rotate-180",
                          )}
                        />
                      </CollapsibleTrigger>
                      <CollapsibleContent className="border-border space-y-2 border-t px-4 py-3">
                        <p className="text-muted-foreground text-xs">
                          请核对类目、属性和发货地区。设为发布模板后会替换对应店铺的默认模板。
                        </p>
                        <pre className="bg-muted max-h-60 overflow-auto rounded-md p-3 text-xs">
                          {JSON.stringify(detail.profile, null, 2)}
                        </pre>
                      </CollapsibleContent>
                    </div>
                  </Collapsible>
                ) : null}

                {detail.listings.length === 0 ? (
                  <Empty className="border py-8">
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        <Icons.product />
                      </EmptyMedia>
                      <EmptyTitle>暂无刊登记录</EmptyTitle>
                      <EmptyDescription>
                        该管家商品尚未关联到任何有效店铺的刊登记录。
                      </EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                ) : (
                  <div className="space-y-4">
                    {detail.listings.map((row, index) => {
                      const validImages = row.images.filter((url) =>
                        /^https:\/\//i.test(url),
                      );
                      return (
                        <Card key={index} className="shadow-none">
                          <CardHeader className="pb-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="space-y-0.5">
                                <CardTitle className="text-sm">
                                  {row.shop?.name ?? "店铺未匹配"}
                                </CardTitle>
                                <CardDescription className="font-mono text-xs">
                                  闲鱼 ID {row.itemId || "未发布"}
                                </CardDescription>
                              </div>
                              {row.shop?.valid ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    setConfirmTemplate({
                                      productId: detail.productId,
                                      shopId: row.shop!.id,
                                      shopName: row.shop!.name,
                                      updated: detail.updated,
                                    })
                                  }
                                >
                                  设为发布模板
                                </Button>
                              ) : (
                                <Badge variant="destructive">店铺未授权</Badge>
                              )}
                            </div>
                          </CardHeader>
                          <CardContent className="space-y-3 text-xs">
                            <div className="text-foreground text-sm font-medium">
                              {row.title}
                            </div>
                            <p className="text-muted-foreground bg-muted/40 rounded-md p-3 leading-relaxed whitespace-pre-wrap break-words">
                              {row.description || "暂无描述"}
                            </p>
                            {validImages.length > 0 ? (
                              <div className="grid grid-cols-4 gap-2">
                                {validImages.map((url, imgIdx) => (
                                  <button
                                    key={`${url}-${imgIdx}`}
                                    type="button"
                                    className="border-border bg-muted relative aspect-square overflow-hidden rounded-md border hover:opacity-90"
                                    onClick={() =>
                                      setLightbox({
                                        images: validImages,
                                        index: imgIdx,
                                      })
                                    }
                                  >
                                    <Image
                                      fill
                                      alt={`刊登图 ${imgIdx + 1}`}
                                      className="object-cover"
                                      sizes="100px"
                                      src={url}
                                      unoptimized
                                    />
                                  </button>
                                ))}
                              </div>
                            ) : null}
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                )}
              </>
            ) : null}
          </div>

          <SheetFooter className="border-border flex-row justify-end gap-2 border-t px-6 py-4">
            <Button
              variant="outline"
              disabled={stageMutation.isPending}
              onClick={() => setDetailProductId(null)}
            >
              关闭
            </Button>
            <LoadingButton
              loading={stageMutation.isPending}
              loadingLabel="加入待审核中…"
              disabled={
                !detail ||
                !detail.listings.length ||
                detail.listings.some((row) => !row.shop?.valid || !row.itemId)
              }
              onClick={() => detail && stageMutation.mutate(detail)}
            >
              加入待审核
            </LoadingButton>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <AlertModal
        isOpen={Boolean(confirmTemplate)}
        loading={templateMutation.isPending}
        title="替换店铺发布模板"
        description={`确认将管家商品 ${confirmTemplate?.productId ?? ""} 设为「${confirmTemplate?.shopName ?? ""}」的发布模板？保存后会立即替换该店铺原有的类目、属性与发货模板配置。`}
        confirmLabel="确认替换"
        onClose={() => setConfirmTemplate(null)}
        onConfirm={() => {
          if (!confirmTemplate) return;
          templateMutation.mutate({
            productId: confirmTemplate.productId,
            shopId: confirmTemplate.shopId,
            updated: confirmTemplate.updated,
          });
        }}
      />

      <ImageLightbox
        images={lightbox?.images ?? []}
        open={Boolean(lightbox)}
        startIndex={lightbox?.index ?? 0}
        labels={{ imageAlt: "闲鱼刊登图预览" }}
        onClose={() => setLightbox(null)}
      />
    </PageContainer>
  );
}
