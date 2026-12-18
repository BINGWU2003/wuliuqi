"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import type { stagedListings } from "@wuliuqi/domain";
import type { AccountAttributes } from "@wuliuqi/types";
import Image from "next/image";
import Link from "next/link";
import { parseAsInteger, parseAsString, useQueryStates } from "nuqs";
import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
import { CellTooltip } from "@/components/cell-tooltip";
import { DataTable } from "@/components/data-table/data-table";
import { DataTableSkeleton } from "@/components/data-table/data-table-skeleton";
import { DataTableViewOptions } from "@/components/data-table/data-table-view-options";
import { Icons } from "@/components/icons";
import { ImageLightbox } from "@/components/image-lightbox";
import PageContainer from "@/components/layout/page-container";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { LoadingButton } from "@/components/ui/loading-button";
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AccountDialog } from "@/features/accounts/components/account-dialog";
import {
  XIANYU_ENDPOINT,
  XIANYU_PRODUCT_STATUS_LABELS,
  XIANYU_STAGED_STATE_LABELS,
} from "@/features/xianyu/constants";
import { useDataTable } from "@/hooks/use-data-table";
import { requestJson } from "@/lib/client-api";
import type { DataTableFeatures } from "@/lib/data-table-features";
import { errorMessage } from "@/lib/feedback";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";

type StagedResult = Awaited<ReturnType<typeof stagedListings>>;
type StagedRow = StagedResult["list"][number];
type LocalResponse = {
  view: "local";
  result: StagedResult;
};

const PAGE_SIZE = 20;
const REVIEWABLE_REMOTE_STATUSES = new Set([21, 22, 31, 36]);

function buildReviewPayload(
  row: StagedRow,
  aiSuggestion?: AccountAttributes,
): NonNullable<React.ComponentProps<typeof AccountDialog>["review"]> {
  const draft = row.draft as { status?: unknown } | null;
  return {
    itemId: row.itemId,
    version: row.version,
    shop: row.shop,
    remote: row.remote,
    values: {
      serialNumber: "",
      title: row.remote.title,
      description: row.remote.description
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll("\n", "<br>"),
      images: row.remote.images,
      price: row.remote.priceCents / 100,
      costPrice: 0,
      email: "",
      attributes: {
        ...row.attributes,
        ...aiSuggestion,
      },
      ...(row.draft as object),
      status:
        row.remote.status === 22 && String(draft?.status) !== "2" ? "1" : "2",
      xianyuUrl: `https://www.goofish.com/item?id=${row.itemId}`,
    },
  };
}

export function XianyuPendingView() {
  const queryClient = useQueryClient();
  const [params, setParams] = useQueryStates(
    {
      tab: parseAsString.withDefault("pending"),
      shopId: parseAsString.withDefault(""),
      page: parseAsInteger.withDefault(1),
    },
    { shallow: true },
  );

  const ignored = params.tab === "ignored";
  const [review, setReview] =
    useState<React.ComponentProps<typeof AccountDialog>["review"]>();
  const [previewItemId, setPreviewItemId] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{
    images: string[];
    index: number;
  } | null>(null);
  const [suggestions, setSuggestions] = useState<
    Record<string, AccountAttributes>
  >({});

  const localQuery = useQuery({
    queryKey: [
      "xianyu",
      "local",
      { ignored, shopId: params.shopId, page: params.page },
    ],
    queryFn: () => {
      const search = new URLSearchParams({
        view: "local",
        page: String(params.page),
      });
      if (ignored) search.set("ignored", "1");
      if (params.shopId) search.set("shopId", params.shopId);
      return requestJson<LocalResponse>(
        `${XIANYU_ENDPOINT}?${search.toString()}`,
      );
    },
    placeholderData: keepPreviousData,
  });

  const reviewModeMutation = useMutation({
    mutationFn: ({
      itemId,
      version,
      mode,
    }: {
      itemId: string;
      version: string;
      mode: "ignore" | "restore";
    }) =>
      requestJson(XIANYU_ENDPOINT, {
        method: "POST",
        body: JSON.stringify({ action: "review", mode, itemId, version }),
      }),
    onSuccess: (_, variables) => {
      toast.success(
        variables.mode === "ignore" ? "已移入已忽略列表" : "已恢复至待审核",
      );
      if (previewItemId === variables.itemId) {
        setPreviewItemId(null);
      }
      void queryClient.invalidateQueries({ queryKey: ["xianyu"] });
    },
    onError: (err) => toast.error(errorMessage(err, "操作失败")),
  });

  const suggestMutation = useMutation({
    mutationFn: ({ itemId, version }: { itemId: string; version: string }) =>
      requestJson<AccountAttributes>(XIANYU_ENDPOINT, {
        method: "POST",
        body: JSON.stringify({ action: "suggest", itemId, version }),
      }),
    onSuccess: (result, variables) => {
      setSuggestions((prev) => ({ ...prev, [variables.itemId]: result }));
      const count = Object.keys(result).length;
      if (count === 0) {
        toast.info("没有识别出更多可靠属性");
      } else {
        toast.success(`已补充 ${count} 项 AI 建议属性`);
      }
    },
    onError: (err) => toast.error(errorMessage(err, "AI 属性识别失败")),
  });

  const result = localQuery.data?.result;
  const rows = useMemo(() => result?.list ?? [], [result?.list]);
  const definitions = useMemo(
    () => result?.definitions ?? [],
    [result?.definitions],
  );
  const shops = useMemo(() => result?.shops ?? [], [result?.shops]);
  const total = result?.count ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const previewRow = useMemo(
    () => rows.find((item) => item.itemId === previewItemId) ?? null,
    [rows, previewItemId],
  );

  const shopOptions = useMemo(
    () => [
      { value: "__all", label: "全部店铺" },
      ...shops.map((shop) => ({ value: shop.id, label: shop.name })),
    ],
    [shops],
  );

  const getRowAttributeBadges = useCallback(
    (row: StagedRow) => {
      const aiMap = suggestions[row.itemId];
      const items: Array<{ key: string; label: string; isAi: boolean }> = [];
      for (const field of definitions) {
        const aiValue = aiMap?.[field.attrKey];
        const value = row.attributes[field.attrKey] ?? aiValue;
        if (value === undefined) continue;
        const display =
          field.options.find((opt) => opt.value === value)?.label ??
          String(value);
        items.push({
          key: field.attrKey,
          label: `${field.label} ${display}`,
          isAi:
            aiValue !== undefined &&
            row.attributes[field.attrKey] === undefined,
        });
      }
      return items;
    },
    [definitions, suggestions],
  );

  const openApproveDialog = useCallback(
    (row: StagedRow) => {
      setPreviewItemId(null);
      setReview(buildReviewPayload(row, suggestions[row.itemId]));
    },
    [suggestions],
  );

  const suggestingItemId = suggestMutation.isPending
    ? suggestMutation.variables?.itemId
    : undefined;

  const isMutatingRow = reviewModeMutation.isPending;

  const columns = useMemo<ColumnDef<DataTableFeatures, StagedRow>[]>(
    () => [
      {
        id: "cover",
        header: "封面",
        size: 64,
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => {
          const item = row.original;
          const cover = item.remote.images[0];
          return (
            <button
              type="button"
              aria-label={`预览 ${item.remote.title}`}
              className="border-border bg-muted relative block size-11 overflow-hidden rounded-md border"
              onClick={() => setPreviewItemId(item.itemId)}
            >
              {cover ? (
                <Image
                  fill
                  alt={item.remote.title}
                  className="object-cover"
                  sizes="44px"
                  src={cover}
                  unoptimized
                />
              ) : (
                <span className="text-muted-foreground flex size-full items-center justify-center">
                  <Icons.media className="size-4" />
                </span>
              )}
            </button>
          );
        },
      },
      {
        id: "title",
        accessorFn: (row) => row.remote.title,
        header: "商品信息",
        size: 280,
        enableSorting: false,
        enableHiding: false,
        meta: { label: "商品信息" },
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="min-w-0 space-y-1">
              <button
                type="button"
                className="hover:text-primary block max-w-64 truncate text-left font-medium transition-colors"
                onClick={() => setPreviewItemId(item.itemId)}
              >
                <CellTooltip text={item.remote.title} />
              </button>
              <div className="text-muted-foreground flex flex-wrap items-center gap-1.5 text-xs">
                <span className="font-mono">闲鱼 {item.itemId}</span>
                <span>·</span>
                <span>{item.remote.images.length} 图</span>
              </div>
            </div>
          );
        },
      },
      {
        id: "shop",
        accessorKey: "shop",
        header: "所属店铺",
        size: 140,
        enableSorting: false,
        meta: { label: "所属店铺" },
        cell: ({ row }) => (
          <CellTooltip text={row.original.shop} className="max-w-32 text-sm" />
        ),
      },
      {
        id: "price",
        accessorFn: (row) => row.remote.priceCents,
        header: "售价",
        size: 100,
        enableSorting: false,
        meta: { label: "售价" },
        cell: ({ row }) => (
          <span className="font-mono font-medium tabular-nums">
            {formatPrice(row.original.remote.priceCents / 100)}
          </span>
        ),
      },
      {
        id: "status",
        accessorKey: "state",
        header: "状态",
        size: 148,
        enableSorting: false,
        meta: { label: "状态" },
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge
                variant={
                  item.state === "conflict" ? "destructive" : "secondary"
                }
              >
                {XIANYU_STAGED_STATE_LABELS[item.state] ?? item.state}
              </Badge>
              <Badge variant="outline">
                {XIANYU_PRODUCT_STATUS_LABELS[item.remote.status] ?? "未知"}
              </Badge>
            </div>
          );
        },
      },
      {
        id: "attributes",
        header: "属性识别",
        size: 200,
        enableSorting: false,
        meta: { label: "属性识别" },
        cell: ({ row }) => {
          const badges = getRowAttributeBadges(row.original);
          if (badges.length === 0) {
            return (
              <span className="text-muted-foreground text-xs">待识别</span>
            );
          }
          return (
            <div className="flex flex-wrap gap-1">
              {badges.slice(0, 2).map((badge) => (
                <Badge
                  key={badge.key}
                  variant={badge.isAi ? "outline" : "secondary"}
                  className="max-w-32 truncate font-normal"
                >
                  {badge.isAi ? "AI · " : ""}
                  {badge.label}
                </Badge>
              ))}
              {badges.length > 2 ? (
                <Badge variant="outline">+{badges.length - 2}</Badge>
              ) : null}
            </div>
          );
        },
      },
      {
        id: "actions",
        header: "操作",
        size: 184,
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => {
          const item = row.original;
          const canReview =
            item.state === "pending" &&
            REVIEWABLE_REMOTE_STATUSES.has(item.remote.status);
          const hasAiSuggestion = Boolean(suggestions[item.itemId]);

          return (
            <div className="flex items-center justify-end gap-1.5">
              {canReview ? (
                <Button
                  size="sm"
                  disabled={isMutatingRow}
                  onClick={() => openApproveDialog(item)}
                >
                  审核入库
                </Button>
              ) : item.state === "conflict" ? (
                <Link
                  href="/dashboard/xianyu/sync#alerts"
                  className={cn(
                    buttonVariants({ size: "sm", variant: "outline" }),
                  )}
                >
                  处理冲突
                </Link>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setPreviewItemId(item.itemId)}
                >
                  预览
                </Button>
              )}

              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`更多操作 ${item.remote.title}`}
                    />
                  }
                >
                  <Icons.ellipsis className="size-4" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  <DropdownMenuItem
                    onClick={() => setPreviewItemId(item.itemId)}
                  >
                    <Icons.eye className="size-4" />
                    查看图文详情
                  </DropdownMenuItem>
                  {canReview ? (
                    <DropdownMenuItem
                      disabled={suggestingItemId === item.itemId}
                      onClick={() =>
                        suggestMutation.mutate({
                          itemId: item.itemId,
                          version: item.version,
                        })
                      }
                    >
                      <Icons.sparkles className="size-4" />
                      AI 补充属性
                    </DropdownMenuItem>
                  ) : null}
                  {hasAiSuggestion ? (
                    <DropdownMenuItem
                      onClick={() =>
                        setSuggestions((prev) => {
                          const next = { ...prev };
                          delete next[item.itemId];
                          return next;
                        })
                      }
                    >
                      <Icons.close className="size-4" />
                      清除 AI 建议
                    </DropdownMenuItem>
                  ) : null}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    disabled={isMutatingRow}
                    onClick={() =>
                      reviewModeMutation.mutate({
                        itemId: item.itemId,
                        version: item.version,
                        mode: ignored ? "restore" : "ignore",
                      })
                    }
                  >
                    {ignored ? (
                      <>
                        <Icons.restore className="size-4" />
                        取消忽略
                      </>
                    ) : (
                      <>
                        <Icons.ban className="size-4" />
                        忽略此商品
                      </>
                    )}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      },
    ],
    [
      getRowAttributeBadges,
      ignored,
      isMutatingRow,
      openApproveDialog,
      reviewModeMutation,
      suggestMutation,
      suggestingItemId,
      suggestions,
    ],
  );

  const { table } = useDataTable({
    data: rows,
    columns,
    pageCount,
    shallow: true,
    initialState: {
      pagination: { pageIndex: params.page - 1, pageSize: PAGE_SIZE },
      columnPinning: { start: [], end: ["actions"] },
    },
    getRowId: (row) => row.itemId,
  });

  const hasShopFilter = Boolean(params.shopId);

  const emptyState = hasShopFilter ? (
    <Empty className="border-0 py-12">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icons.search />
        </EmptyMedia>
        <EmptyTitle>
          {ignored ? "该店铺暂无已忽略商品" : "该店铺暂无待审核商品"}
        </EmptyTitle>
        <EmptyDescription>
          尝试切换店铺或清空店铺筛选以查看全部商品。
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button
          size="sm"
          variant="outline"
          onClick={() => void setParams({ shopId: "", page: 1 })}
        >
          清空筛选
        </Button>
      </EmptyContent>
    </Empty>
  ) : ignored ? (
    <Empty className="border-0 py-12">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icons.checks />
        </EmptyMedia>
        <EmptyTitle>暂无已忽略商品</EmptyTitle>
        <EmptyDescription>
          被忽略的闲鱼商品会归档在此，需要时可随时恢复审核。
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  ) : (
    <Empty className="border-0 py-12">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icons.product />
        </EmptyMedia>
        <EmptyTitle>暂无待审核商品</EmptyTitle>
        <EmptyDescription>
          请先前往「店铺管理」批量扫描或在商品详情中导入闲鱼商品。
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Link
          href="/dashboard/xianyu/shops"
          className={cn(buttonVariants({ size: "sm" }))}
        >
          前往店铺管理
          <Icons.arrowRight className="size-4" />
        </Link>
      </EmptyContent>
    </Empty>
  );

  const previewBadges = previewRow ? getRowAttributeBadges(previewRow) : [];
  const previewCanReview = previewRow
    ? previewRow.state === "pending" &&
      REVIEWABLE_REMOTE_STATUSES.has(previewRow.remote.status)
    : false;

  return (
    <PageContainer
      pageTitle="待审核商品"
      pageDescription={`共 ${total} 条${ignored ? "已忽略" : "待审核"}记录，首次入库需人工审核，关联后自动同步公开信息。`}
      pageHeaderAction={
        <>
          <Link
            href="/dashboard/xianyu/shops"
            className={cn(buttonVariants({ variant: "outline" }))}
          >
            <Icons.store className="size-4" />
            店铺管理
          </Link>
          <Link
            href="/dashboard/xianyu/sync"
            className={cn(buttonVariants({ variant: "outline" }))}
          >
            <Icons.refresh className="size-4" />
            同步日志
          </Link>
        </>
      }
    >
      <div className="flex flex-1 flex-col gap-4">
        {localQuery.isError ? (
          <Alert variant="destructive">
            <Icons.alertCircle className="size-4" />
            <AlertDescription>
              {errorMessage(localQuery.error, "加载待审核商品失败")}
            </AlertDescription>
          </Alert>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Tabs
              value={ignored ? "ignored" : "pending"}
              onValueChange={(value) =>
                void setParams({
                  tab: value === "ignored" ? "ignored" : "pending",
                  page: 1,
                })
              }
            >
              <TabsList>
                <TabsTrigger value="pending">待审核</TabsTrigger>
                <TabsTrigger value="ignored">已忽略</TabsTrigger>
              </TabsList>
            </Tabs>

            <Select
              items={shopOptions}
              value={params.shopId || "__all"}
              onValueChange={(value) =>
                void setParams({
                  shopId: !value || value === "__all" ? "" : value,
                  page: 1,
                })
              }
            >
              <SelectTrigger className="w-44">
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

            {hasShopFilter ? (
              <Button
                type="button"
                variant="ghost"
                onClick={() => void setParams({ shopId: "", page: 1 })}
              >
                <Icons.close className="size-4" />
                重置
              </Button>
            ) : null}
          </div>

          <div className="hidden items-center gap-2 sm:flex">
            <Button
              size="icon"
              variant="outline"
              aria-label="刷新列表"
              disabled={localQuery.isFetching}
              onClick={() => void localQuery.refetch()}
            >
              <Icons.refresh
                className={cn(
                  "size-4",
                  localQuery.isFetching && "animate-spin",
                )}
              />
            </Button>
            <DataTableViewOptions table={table} align="end" />
          </div>
        </div>

        {/* Desktop DataTable */}
        <div className="hidden min-h-[500px] flex-1 flex-col sm:flex">
          {localQuery.isLoading ? (
            <DataTableSkeleton
              columnCount={7}
              rowCount={8}
              withViewOptions={false}
              withPagination
              cellWidths={[
                "64px",
                "280px",
                "140px",
                "100px",
                "148px",
                "200px",
                "184px",
              ]}
            />
          ) : (
            <DataTable
              table={table}
              emptyState={emptyState}
              pageSizeOptions={[PAGE_SIZE]}
              aria-busy={
                localQuery.isPlaceholderData ||
                localQuery.isFetching ||
                undefined
              }
              className={cn(
                "transition-opacity",
                (localQuery.isPlaceholderData || localQuery.isFetching) &&
                  "opacity-60 delay-150",
              )}
            />
          )}
        </div>

        {/* Mobile Cards */}
        <div
          aria-busy={
            localQuery.isPlaceholderData || localQuery.isFetching || undefined
          }
          className={cn(
            "space-y-3 transition-opacity sm:hidden",
            !localQuery.isLoading &&
              (localQuery.isPlaceholderData || localQuery.isFetching) &&
              "opacity-60 delay-150",
          )}
        >
          {localQuery.isLoading ? (
            Array.from({ length: 4 }).map((_, index) => (
              <Card key={index} className="py-0 shadow-none">
                <CardContent className="space-y-3 p-3.5">
                  <div className="flex gap-3">
                    <Skeleton className="size-16 shrink-0 rounded-lg" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-4 w-4/5" />
                      <div className="flex gap-2">
                        <Skeleton className="h-5 w-14 rounded-full" />
                        <Skeleton className="h-5 w-14 rounded-full" />
                      </div>
                      <Skeleton className="h-3.5 w-32" />
                    </div>
                  </div>
                  <div className="border-border flex gap-2 border-t pt-2.5">
                    <Skeleton className="h-8 flex-1 rounded-md" />
                    <Skeleton className="h-8 w-20 rounded-md" />
                  </div>
                </CardContent>
              </Card>
            ))
          ) : rows.length === 0 ? (
            <div className="border-border rounded-xl border">{emptyState}</div>
          ) : (
            rows.map((row) => {
              const canReview =
                row.state === "pending" &&
                REVIEWABLE_REMOTE_STATUSES.has(row.remote.status);
              const cover = row.remote.images[0];
              const badges = getRowAttributeBadges(row);

              return (
                <Card key={row.itemId} className="py-0 shadow-none">
                  <CardContent className="space-y-3 p-3.5">
                    <div className="flex gap-3">
                      <button
                        type="button"
                        className="border-border bg-muted relative size-16 shrink-0 overflow-hidden rounded-lg border"
                        onClick={() => setPreviewItemId(row.itemId)}
                      >
                        {cover ? (
                          <Image
                            fill
                            alt={row.remote.title}
                            className="object-cover"
                            sizes="64px"
                            src={cover}
                            unoptimized
                          />
                        ) : (
                          <span className="text-muted-foreground flex size-full items-center justify-center">
                            <Icons.media className="size-5" />
                          </span>
                        )}
                      </button>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-1.5">
                          <Badge
                            variant={
                              row.state === "conflict"
                                ? "destructive"
                                : "secondary"
                            }
                          >
                            {XIANYU_STAGED_STATE_LABELS[row.state] ?? row.state}
                          </Badge>
                          <Badge variant="outline">
                            {XIANYU_PRODUCT_STATUS_LABELS[row.remote.status] ??
                              "未知"}
                          </Badge>
                        </div>
                        <button
                          type="button"
                          className="line-clamp-2 text-left text-sm font-medium"
                          onClick={() => setPreviewItemId(row.itemId)}
                        >
                          {row.remote.title}
                        </button>
                        <div className="text-muted-foreground flex items-center justify-between text-xs">
                          <span>{row.shop}</span>
                          <strong className="text-foreground font-mono text-sm">
                            {formatPrice(row.remote.priceCents / 100)}
                          </strong>
                        </div>
                      </div>
                    </div>

                    {badges.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {badges.slice(0, 4).map((badge) => (
                          <Badge
                            key={badge.key}
                            variant={badge.isAi ? "outline" : "secondary"}
                            className="font-normal"
                          >
                            {badge.isAi ? "AI · " : ""}
                            {badge.label}
                          </Badge>
                        ))}
                      </div>
                    ) : null}

                    <div className="border-border flex flex-wrap gap-2 border-t pt-2.5">
                      {canReview ? (
                        <Button
                          size="sm"
                          className="flex-1"
                          disabled={isMutatingRow}
                          onClick={() => openApproveDialog(row)}
                        >
                          审核入库
                        </Button>
                      ) : null}
                      {canReview ? (
                        <LoadingButton
                          size="sm"
                          variant="outline"
                          loading={suggestingItemId === row.itemId}
                          loadingLabel="AI 识别中…"
                          onClick={() =>
                            suggestMutation.mutate({
                              itemId: row.itemId,
                              version: row.version,
                            })
                          }
                        >
                          <Icons.sparkles className="size-4" />
                          AI 补充
                        </LoadingButton>
                      ) : null}
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isMutatingRow}
                        onClick={() =>
                          reviewModeMutation.mutate({
                            itemId: row.itemId,
                            version: row.version,
                            mode: ignored ? "restore" : "ignore",
                          })
                        }
                      >
                        {ignored ? "取消忽略" : "忽略"}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })
          )}

          {pageCount > 1 ? (
            <div className="flex items-center justify-between pt-2 text-sm">
              <span className="text-muted-foreground tabular-nums">
                第 {params.page} / {pageCount} 页 · 共 {total} 条
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={params.page <= 1 || localQuery.isFetching}
                  onClick={() => void setParams({ page: params.page - 1 })}
                >
                  上一页
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={params.page >= pageCount || localQuery.isFetching}
                  onClick={() => void setParams({ page: params.page + 1 })}
                >
                  下一页
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Preview Sheet */}
      <Sheet
        open={Boolean(previewRow)}
        onOpenChange={(open) => {
          if (!open) setPreviewItemId(null);
        }}
      >
        <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-xl">
          {previewRow ? (
            <>
              <SheetHeader className="border-border border-b px-6 py-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant={
                      previewRow.state === "conflict"
                        ? "destructive"
                        : "secondary"
                    }
                  >
                    {XIANYU_STAGED_STATE_LABELS[previewRow.state] ??
                      previewRow.state}
                  </Badge>
                  <Badge variant="outline">
                    {XIANYU_PRODUCT_STATUS_LABELS[previewRow.remote.status] ??
                      "未知状态"}
                  </Badge>
                  <span className="text-muted-foreground font-mono text-xs">
                    闲鱼 {previewRow.itemId}
                  </span>
                </div>
                <SheetTitle className="mt-1 text-base leading-snug">
                  {previewRow.remote.title}
                </SheetTitle>
                <SheetDescription className="flex items-center justify-between">
                  <span>{previewRow.shop}</span>
                  <strong className="text-foreground font-mono text-base">
                    {formatPrice(previewRow.remote.priceCents / 100)}
                  </strong>
                </SheetDescription>
              </SheetHeader>

              <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5 text-sm">
                {previewRow.state === "conflict" ? (
                  <Alert variant="destructive">
                    <Icons.warning className="size-4" />
                    <AlertDescription>
                      链接重复或两端内容存在冲突，已保留本地数据。请核对店铺关联或前往{" "}
                      <Link
                        href="/dashboard/xianyu/sync#alerts"
                        className="font-medium underline underline-offset-4"
                      >
                        同步日志
                      </Link>{" "}
                      处理。
                    </AlertDescription>
                  </Alert>
                ) : null}

                {/* Image Gallery */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-medium">
                      商品图片（{previewRow.remote.images.length} 张）
                    </h3>
                    {previewRow.remote.images.length > 0 ? (
                      <span className="text-muted-foreground text-xs">
                        点击图片放大查看
                      </span>
                    ) : null}
                  </div>
                  {previewRow.remote.images.length === 0 ? (
                    <p className="text-muted-foreground text-xs">
                      暂无商品图片
                    </p>
                  ) : (
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                      {previewRow.remote.images.map((url, idx) => (
                        <button
                          key={`${url}-${idx}`}
                          type="button"
                          className="border-border bg-muted relative aspect-square overflow-hidden rounded-lg border transition-opacity hover:opacity-90"
                          onClick={() =>
                            setLightbox({
                              images: previewRow.remote.images,
                              index: idx,
                            })
                          }
                        >
                          <Image
                            fill
                            alt={`商品图 ${idx + 1}`}
                            className="object-cover"
                            sizes="120px"
                            src={url}
                            unoptimized
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Description */}
                <div className="space-y-2">
                  <h3 className="text-sm font-medium">闲鱼描述</h3>
                  <div className="bg-muted/40 border-border rounded-lg border p-3.5 text-xs leading-relaxed whitespace-pre-wrap break-words">
                    {previewRow.remote.description || "暂无描述内容"}
                  </div>
                </div>

                {/* Attributes & AI Suggestions */}
                {previewCanReview ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-medium">属性识别</h3>
                      <div className="flex items-center gap-1.5">
                        {suggestions[previewRow.itemId] ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              setSuggestions((prev) => {
                                const next = { ...prev };
                                delete next[previewRow.itemId];
                                return next;
                              })
                            }
                          >
                            清除 AI 建议
                          </Button>
                        ) : null}
                        <LoadingButton
                          size="sm"
                          variant="outline"
                          loading={suggestingItemId === previewRow.itemId}
                          loadingLabel="AI 识别中…"
                          onClick={() =>
                            suggestMutation.mutate({
                              itemId: previewRow.itemId,
                              version: previewRow.version,
                            })
                          }
                        >
                          <Icons.sparkles className="size-4" />
                          AI 补充属性
                        </LoadingButton>
                      </div>
                    </div>

                    {previewBadges.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {previewBadges.map((badge) => (
                          <Badge
                            key={badge.key}
                            variant={badge.isAi ? "outline" : "secondary"}
                          >
                            {badge.isAi ? "AI · " : ""}
                            {badge.label}
                          </Badge>
                        ))}
                      </div>
                    ) : (
                      <p className="text-muted-foreground text-xs">
                        暂未识别出属性，点击「AI
                        补充属性」将标题、描述与字段定义发送至后台模型辅助识别。
                      </p>
                    )}
                  </div>
                ) : null}
              </div>

              <SheetFooter className="border-border flex-row justify-between border-t px-6 py-4">
                <LoadingButton
                  variant="outline"
                  loading={reviewModeMutation.isPending}
                  loadingLabel="处理中…"
                  onClick={() =>
                    reviewModeMutation.mutate({
                      itemId: previewRow.itemId,
                      version: previewRow.version,
                      mode: ignored ? "restore" : "ignore",
                    })
                  }
                >
                  {ignored ? "取消忽略" : "忽略此商品"}
                </LoadingButton>
                {previewCanReview ? (
                  <Button onClick={() => openApproveDialog(previewRow)}>
                    审核入库
                  </Button>
                ) : null}
              </SheetFooter>
            </>
          ) : null}
        </SheetContent>
      </Sheet>

      {review ? (
        <AccountDialog
          open
          review={review}
          onClose={() => {
            setReview(undefined);
            void queryClient.invalidateQueries({ queryKey: ["xianyu"] });
          }}
        />
      ) : null}

      <ImageLightbox
        images={lightbox?.images ?? []}
        open={Boolean(lightbox)}
        startIndex={lightbox?.index ?? 0}
        labels={{ imageAlt: "闲鱼商品图预览" }}
        onClose={() => setLightbox(null)}
      />
    </PageContainer>
  );
}
