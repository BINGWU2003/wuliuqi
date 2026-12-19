"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import {
  DEFAULT_GAME_KEY,
  EMAIL_BIND_STATUS,
  EMAIL_BIND_STATUS_LABELS,
  type AdminEmail,
  type EmailBindStatus,
} from "@wuliuqi/types";
import Link from "next/link";
import { parseAsInteger, parseAsString, useQueryStates } from "nuqs";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { CellTooltip } from "@/components/cell-tooltip";
import { DataTable } from "@/components/data-table/data-table";
import { DataTableSkeleton } from "@/components/data-table/data-table-skeleton";
import { DataTableViewOptions } from "@/components/data-table/data-table-view-options";
import { Icons } from "@/components/icons";
import PageContainer from "@/components/layout/page-container";
import { AlertModal } from "@/components/modal/alert-modal";
import { EmailStatusBadge } from "@/components/status-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useDataTable } from "@/hooks/use-data-table";
import { deleteEmail, fetchEmails } from "@/lib/client-api";
import type { DataTableFeatures } from "@/lib/data-table-features";
import { errorMessage } from "@/lib/feedback";
import { EMPTY_VALUE, formatDate, formatDisplayValue } from "@/lib/format";
import { cn, scrollPageToTop } from "@/lib/utils";
import { EmailSheet } from "./email-sheet";

const BIND_STATUS_OPTIONS = [
  { value: "all", label: "全部状态" },
  {
    value: String(EMAIL_BIND_STATUS.unbound),
    label: EMAIL_BIND_STATUS_LABELS[EMAIL_BIND_STATUS.unbound],
  },
  {
    value: String(EMAIL_BIND_STATUS.bound),
    label: EMAIL_BIND_STATUS_LABELS[EMAIL_BIND_STATUS.bound],
  },
];

function isEmailLinked(email: AdminEmail) {
  return Boolean(email.boundAccountId);
}

export function EmailsView() {
  const queryClient = useQueryClient();
  const [params, setParams] = useQueryStates(
    {
      page: parseAsInteger.withDefault(1),
      perPage: parseAsInteger.withDefault(20),
      q: parseAsString.withDefault(""),
      bindStatus: parseAsString.withDefault("all"),
      create: parseAsString,
      edit: parseAsInteger,
    },
    { history: "replace", shallow: true },
  );

  const [keywordInput, setKeywordInput] = useState(params.q);
  const [deleteTarget, setDeleteTarget] = useState<AdminEmail | null>(null);

  const queryParams = useMemo(
    () => ({
      game_key: DEFAULT_GAME_KEY,
      page: params.page,
      limit: params.perPage,
      keyword: params.q || undefined,
      bind_status:
        params.bindStatus === "all"
          ? undefined
          : (Number(params.bindStatus) as EmailBindStatus),
    }),
    [params.page, params.perPage, params.q, params.bindStatus],
  );

  const emailsQuery = useQuery({
    queryKey: ["emails", "list", queryParams],
    queryFn: () => fetchEmails(queryParams),
    placeholderData: keepPreviousData,
  });

  const deleteMutation = useMutation({
    mutationFn: (email: AdminEmail) => deleteEmail(email.id, email.gameKey),
    onSuccess: () => {
      setDeleteTarget(null);
      toast.success("邮箱已删除");
      void queryClient.invalidateQueries({ queryKey: ["emails"] });
      void queryClient.invalidateQueries({ queryKey: ["email-postfixes"] });
    },
    onError: (err) => toast.error(errorMessage(err, "删除失败")),
  });

  const emails = emailsQuery.data?.list ?? [];
  const total = emailsQuery.data?.pagination.total ?? 0;
  const totalPages = emailsQuery.data?.pagination.totalPages ?? 1;

  const columns = useMemo<ColumnDef<DataTableFeatures, AdminEmail>[]>(
    () => [
      {
        id: "email",
        accessorKey: "email",
        header: "邮箱地址",
        size: 320,
        enableHiding: false,
        meta: { label: "邮箱地址" },
        cell: ({ row }) => (
          <CellTooltip
            text={row.original.email}
            className="max-w-72 font-mono font-medium"
          />
        ),
      },
      {
        id: "bindStatus",
        accessorKey: "bindStatus",
        header: "绑定状态",
        size: 120,
        meta: { label: "绑定状态" },
        cell: ({ row }) => (
          <EmailStatusBadge status={row.original.bindStatus} />
        ),
      },
      {
        id: "boundAccount",
        accessorKey: "boundAccountSerialNumber",
        header: "关联账号",
        size: 160,
        meta: { label: "关联账号" },
        cell: ({ row }) => {
          const email = row.original;
          if (!email.boundAccountId) {
            return <span className="text-muted-foreground">{EMPTY_VALUE}</span>;
          }
          return (
            <Link
              href={`/dashboard/accounts?edit=${email.boundAccountId}`}
              className="inline-flex items-center gap-1"
            >
              <Badge variant="secondary" className="hover:bg-accent font-mono">
                {formatDisplayValue(
                  email.boundAccountSerialNumber,
                  `#${email.boundAccountId}`,
                )}
              </Badge>
            </Link>
          );
        },
      },
      {
        id: "updatedAt",
        accessorKey: "updatedAt",
        header: "更新时间",
        size: 160,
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
        size: 132,
        enableHiding: false,
        cell: ({ row }) => {
          const email = row.original;
          const linked = isEmailLinked(email);
          return (
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                className="text-primary hover:text-primary/80 inline-flex cursor-pointer items-center gap-1 text-xs font-medium whitespace-nowrap transition-colors outline-none focus-visible:underline"
                onClick={() => void setParams({ edit: email.id, create: null })}
              >
                <Icons.edit className="size-3.5" />
                编辑
              </button>
              <DropdownMenu>
                <DropdownMenuTrigger
                  aria-label="更多操作"
                  className="text-muted-foreground hover:text-foreground inline-flex cursor-pointer items-center gap-1 text-xs font-medium whitespace-nowrap transition-colors outline-none focus-visible:underline"
                >
                  <Icons.moreHorizontal className="size-3.5" />
                  更多
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-40">
                  <DropdownMenuItem
                    disabled={deleteMutation.isPending || linked}
                    variant="destructive"
                    onClick={() => setDeleteTarget(email)}
                  >
                    <Icons.trash className="size-4" />
                    删除邮箱
                  </DropdownMenuItem>
                  {linked ? (
                    <>
                      <DropdownMenuSeparator />
                      <div className="text-muted-foreground px-2 py-1.5 text-xs">
                        已关联账号，无法删除
                      </div>
                    </>
                  ) : null}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deleteMutation.isPending],
  );

  const { table } = useDataTable({
    data: emails,
    columns,
    pageCount: Math.max(totalPages, 1),
    shallow: true,
    initialState: {
      pagination: { pageIndex: params.page - 1, pageSize: params.perPage },
      columnPinning: { start: [], end: ["actions"] },
    },
  });

  const sheetOpen = Boolean(params.create || params.edit);
  const hasFilters = Boolean(params.q || params.bindStatus !== "all");

  function handleSearchSubmit(event: React.FormEvent) {
    event.preventDefault();
    void setParams({ q: keywordInput.trim() || null, page: 1 });
  }

  function handleResetFilters() {
    setKeywordInput("");
    void setParams({ q: null, bindStatus: "all", page: 1 });
  }

  const emailsEmptyState = hasFilters ? (
    <Empty className="border-0 py-12">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icons.search />
        </EmptyMedia>
        <EmptyTitle>未找到匹配的邮箱</EmptyTitle>
        <EmptyDescription>
          尝试更换搜索关键词或绑定状态筛选，或清空筛选查看全部邮箱。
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
          <Icons.mail />
        </EmptyMedia>
        <EmptyTitle>暂无邮箱记录</EmptyTitle>
        <EmptyDescription>
          新建绑定邮箱以便在管理账号库存时快速关联。
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button
          size="sm"
          onClick={() => void setParams({ create: "1", edit: null })}
        >
          <Icons.add className="size-4" />
          新建邮箱
        </Button>
      </EmptyContent>
    </Empty>
  );

  return (
    <PageContainer
      pageTitle="邮箱管理"
      pageDescription={`共 ${total} 个邮箱资产，支持快速筛选未绑定邮箱并右侧抽屉维护。`}
      pageHeaderAction={
        <>
          <Link
            href="/dashboard/emails/postfixes"
            className={cn(buttonVariants({ variant: "outline" }))}
          >
            <Icons.tag className="size-4" />
            后缀管理
          </Link>
          <Button onClick={() => void setParams({ create: "1", edit: null })}>
            <Icons.add className="size-4" />
            新建邮箱
          </Button>
        </>
      }
    >
      <div className="flex flex-1 flex-col gap-4">
        {emailsQuery.isError ? (
          <Alert variant="destructive">
            <Icons.alertCircle className="size-4" />
            <AlertDescription>
              {errorMessage(emailsQuery.error, "加载邮箱失败")}
            </AlertDescription>
          </Alert>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <form
            onSubmit={handleSearchSubmit}
            className="flex flex-1 flex-wrap items-center gap-2"
          >
            <div className="relative w-full sm:w-64">
              <Icons.search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
              <Input
                placeholder="搜索邮箱地址..."
                className="pl-8"
                value={keywordInput}
                onChange={(event) => setKeywordInput(event.target.value)}
              />
            </div>

            <Select
              items={BIND_STATUS_OPTIONS}
              value={params.bindStatus}
              onValueChange={(value) => {
                if (value) void setParams({ bindStatus: value, page: 1 });
              }}
            >
              <SelectTrigger className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {BIND_STATUS_OPTIONS.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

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
              disabled={emailsQuery.isFetching}
              onClick={() => void emailsQuery.refetch()}
            >
              <Icons.refresh
                className={cn(
                  "size-4",
                  emailsQuery.isFetching && "animate-spin",
                )}
              />
            </Button>
            <DataTableViewOptions table={table} align="end" />
          </div>
        </div>

        {/* Desktop DataTable */}
        <div className="hidden min-h-[500px] flex-1 flex-col sm:flex">
          {emailsQuery.isLoading ? (
            <DataTableSkeleton
              columnCount={5}
              rowCount={10}
              withViewOptions={false}
              withPagination
              cellWidths={["300px", "120px", "160px", "160px", "88px"]}
            />
          ) : (
            <DataTable
              table={table}
              emptyState={emailsEmptyState}
              totalCount={total}
              aria-busy={
                emailsQuery.isPlaceholderData ||
                emailsQuery.isFetching ||
                undefined
              }
              className={cn(
                "transition-opacity",
                (emailsQuery.isPlaceholderData || emailsQuery.isFetching) &&
                  "opacity-60 delay-150",
              )}
            />
          )}
        </div>

        {/* Mobile Card View */}
        <div
          aria-busy={
            emailsQuery.isPlaceholderData || emailsQuery.isFetching || undefined
          }
          className={cn(
            "space-y-3 transition-opacity sm:hidden",
            !emailsQuery.isLoading &&
              (emailsQuery.isPlaceholderData || emailsQuery.isFetching) &&
              "opacity-60 delay-150",
          )}
        >
          {emailsQuery.isLoading ? (
            Array.from({ length: 4 }).map((_, index) => (
              <Card key={index} className="py-0 shadow-none">
                <CardContent className="space-y-3 p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <Skeleton className="h-4 w-48" />
                    <Skeleton className="h-5 w-14 rounded-full" />
                  </div>
                  <div className="flex items-center justify-between">
                    <Skeleton className="h-3.5 w-28" />
                    <Skeleton className="h-3.5 w-24" />
                  </div>
                  <div className="border-border flex gap-2 border-t pt-2.5">
                    <Skeleton className="h-8 flex-1 rounded-md" />
                    <Skeleton className="h-8 w-8 rounded-md" />
                  </div>
                </CardContent>
              </Card>
            ))
          ) : emails.length === 0 ? (
            <div className="border-border rounded-xl border">
              {emailsEmptyState}
            </div>
          ) : (
            emails.map((email) => {
              const linked = isEmailLinked(email);
              return (
                <Card key={email.id} className="py-0 shadow-none">
                  <CardContent className="space-y-3 p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 font-mono text-sm font-medium break-all">
                        {formatDisplayValue(email.email)}
                      </div>
                      <EmailStatusBadge status={email.bindStatus} />
                    </div>
                    <div className="text-muted-foreground flex items-center justify-between text-xs">
                      <span>
                        {email.boundAccountId ? (
                          <Link
                            href={`/dashboard/accounts?edit=${email.boundAccountId}`}
                            className="text-primary underline underline-offset-2"
                          >
                            关联账号{" "}
                            {formatDisplayValue(
                              email.boundAccountSerialNumber,
                              `#${email.boundAccountId}`,
                            )}
                          </Link>
                        ) : (
                          `关联账号 ${EMPTY_VALUE}`
                        )}
                      </span>
                      <span>{formatDate(email.updatedAt)}</span>
                    </div>
                    <div className="border-border flex items-center justify-end gap-4 border-t pt-2.5">
                      <button
                        type="button"
                        className="text-primary hover:text-primary/80 inline-flex cursor-pointer items-center gap-1 text-xs font-medium whitespace-nowrap transition-colors outline-none focus-visible:underline"
                        onClick={() =>
                          void setParams({ edit: email.id, create: null })
                        }
                      >
                        <Icons.edit className="size-3.5" />
                        编辑
                      </button>
                      <button
                        type="button"
                        className="text-destructive hover:text-destructive/80 inline-flex cursor-pointer items-center gap-1 text-xs font-medium whitespace-nowrap transition-colors outline-none focus-visible:underline disabled:pointer-events-none disabled:opacity-40"
                        disabled={deleteMutation.isPending || linked}
                        onClick={() => setDeleteTarget(email)}
                      >
                        <Icons.trash className="size-3.5" />
                        删除
                      </button>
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
                onClick={() => {
                  void setParams({ page: Math.max(1, params.page - 1) });
                  scrollPageToTop();
                }}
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
                onClick={() => {
                  void setParams({
                    page: Math.min(totalPages, params.page + 1),
                  });
                  scrollPageToTop();
                }}
              >
                下一页
              </Button>
            </div>
          ) : null}
        </div>
      </div>

      <EmailSheet
        open={sheetOpen}
        emailId={params.edit ?? undefined}
        onClose={() => void setParams({ create: null, edit: null })}
      />

      <AlertModal
        isOpen={Boolean(deleteTarget)}
        loading={deleteMutation.isPending}
        title="删除邮箱"
        description={`确认删除邮箱「${deleteTarget?.email ?? ""}」？此操作不可撤销。`}
        confirmLabel="删除"
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget);
        }}
      />
    </PageContainer>
  );
}
