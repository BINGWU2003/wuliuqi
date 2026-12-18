"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { recycleBin, restoreAdminAccount } from "@wuliuqi/domain";
import Link from "next/link";
import { parseAsInteger, useQueryState } from "nuqs";
import { toast } from "sonner";
import { Icons } from "@/components/icons";
import PageContainer from "@/components/layout/page-container";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { LoadingButton } from "@/components/ui/loading-button";
import { Skeleton } from "@/components/ui/skeleton";
import { requestJson } from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

const endpoint = "/api/accounts/recycle";
type Records = Awaited<ReturnType<typeof recycleBin>>;

export function RecycleView() {
  const queryClient = useQueryClient();
  const [page, setPage] = useQueryState("page", parseAsInteger.withDefault(1));

  const query = useQuery({
    queryKey: ["accounts", "recycle", page],
    queryFn: () => requestJson<Records>(`${endpoint}?page=${page}`),
  });

  const restoreMutation = useMutation({
    mutationFn: (row: Records["list"][number]) =>
      requestJson<Awaited<ReturnType<typeof restoreAdminAccount>>>(endpoint, {
        method: "POST",
        body: JSON.stringify({ id: row.id, deletedAt: row.deletedAt }),
      }),
    onSuccess: (result) => {
      if (result.needsEmail) toast.warning("已恢复为下架账号，请重新绑定邮箱");
      else toast.success(result.sold ? "已恢复为已售账号" : "已恢复为下架账号");
      if (query.data?.list.length === 1 && page > 1) {
        void setPage(page - 1);
      }
      void queryClient.invalidateQueries({ queryKey: ["accounts"] });
      void queryClient.invalidateQueries({ queryKey: ["statistics"] });
    },
    onError: (err) => toast.error(errorMessage(err, "恢复失败")),
  });

  const records = query.data;

  return (
    <PageContainer
      pageTitle="回收站"
      pageDescription="恢复后保持下架或已售状态，原邮箱仍可用时将自动重新绑定。"
      pageHeaderAction={
        <>
          <Link
            href="/dashboard/accounts"
            className={cn(buttonVariants({ variant: "outline" }))}
          >
            <Icons.chevronLeft className="size-4" />
            返回账号列表
          </Link>
          <Button
            variant="outline"
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
          >
            <Icons.refresh
              className={cn("size-4", query.isFetching && "animate-spin")}
            />
            刷新
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {query.isError ? (
          <Alert variant="destructive">
            <Icons.alertCircle className="size-4" />
            <AlertDescription>
              {errorMessage(query.error, "加载回收站失败")}
            </AlertDescription>
          </Alert>
        ) : null}

        {query.isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-24 w-full rounded-xl" />
            ))}
          </div>
        ) : !records || records.list.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Icons.recycle />
              </EmptyMedia>
              <EmptyTitle>回收站为空</EmptyTitle>
              <EmptyDescription>目前没有已删除的账号记录。</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="space-y-3">
            {records.list.map((row) => {
              const pending =
                row.publication &&
                !["confirmed", "cancelled"].includes(row.publication.state);
              const restoringThis =
                restoreMutation.isPending &&
                restoreMutation.variables?.id === row.id;

              return (
                <Card key={row.id} className="py-0 shadow-none">
                  <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className="font-mono">
                          {row.serialNumber}
                        </Badge>
                        <Badge variant="secondary">
                          {row.sold ? "已售归档" : "已下架"}
                        </Badge>
                        <span className="text-muted-foreground text-xs">
                          {formatDate(row.deletedAt)} 移入
                        </span>
                      </div>
                      <p className="text-sm font-medium break-words">
                        {row.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-3 text-xs">
                        <Link
                          className="text-muted-foreground hover:text-foreground underline underline-offset-2"
                          href={`/dashboard/xianyu/operations?accountId=${row.id}`}
                        >
                          查看商品历史
                        </Link>
                        {pending ? (
                          <Link
                            className="text-destructive underline underline-offset-2"
                            href="/dashboard/xianyu?view=publications"
                          >
                            {row.publication?.message || "请核对闲鱼下架情况"} ·
                            发布记录
                          </Link>
                        ) : null}
                      </div>
                    </div>
                    <LoadingButton
                      variant="outline"
                      loading={restoringThis}
                      disabled={restoreMutation.isPending || Boolean(pending)}
                      onClick={() => restoreMutation.mutate(row)}
                    >
                      <Icons.restore className="size-4" />
                      恢复
                    </LoadingButton>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        {records && records.total > 20 ? (
          <div className="flex items-center justify-between pt-2">
            <Button
              variant="outline"
              disabled={query.isFetching || page <= 1}
              onClick={() => void setPage(Math.max(1, page - 1))}
            >
              上一页
            </Button>
            <span className="text-muted-foreground text-sm tabular-nums">
              第 {page} 页 · 共 {records.total} 条
            </span>
            <Button
              variant="outline"
              disabled={query.isFetching || page * 20 >= records.total}
              onClick={() => void setPage(page + 1)}
            >
              下一页
            </Button>
          </div>
        ) : null}
      </div>
    </PageContainer>
  );
}
