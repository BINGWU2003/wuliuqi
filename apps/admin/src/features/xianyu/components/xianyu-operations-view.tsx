"use client";

import type { productHistory } from "@wuliuqi/domain";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Icons } from "@/components/icons";
import PageContainer from "@/components/layout/page-container";
import { AlertModal } from "@/components/modal/alert-modal";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { channelLabel } from "@/lib/channel-label";
import { requestJson } from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";
import { cn } from "@/lib/utils";

type History = Awaited<ReturnType<typeof productHistory>>;

const api = "/api/xianyu/operations";

function FieldsPreview({
  item,
}: {
  item: { title: string; price: number; description: string; images: string[] };
}) {
  return (
    <div className="space-y-2 text-sm break-all">
      <p className="font-medium">
        {item.title} ·{" "}
        <span className="font-mono">¥{item.price.toFixed(2)}</span>
      </p>
      <p className="text-muted-foreground whitespace-pre-wrap text-xs">
        {item.description || "无描述"}
      </p>
      {item.images.length > 0 ? (
        <ol className="text-muted-foreground list-inside list-decimal text-xs">
          {item.images.map((url, i) => (
            <li key={i} className="truncate">
              {url}
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}

export function XianyuOperationsView({ accountId }: { accountId?: string }) {
  const [page, setPage] = useState(1);
  const [seq, setSeq] = useState(0);
  const [state, setState] = useState<{
    history?: History;
    error?: string;
  }>({});
  const [busy, setBusy] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<{
    title: string;
    description: string;
    body: object;
    destructive?: boolean;
  } | null>(null);

  const { history, error } = state;
  const hasTarget = Boolean(accountId);

  useEffect(() => {
    if (!hasTarget) return;
    const c = new AbortController();
    const params = new URLSearchParams({
      accountId: accountId ?? "",
      page: String(page),
    });
    requestJson<History>(`${api}?${params}`, { signal: c.signal })
      .then((data) => {
        if (!c.signal.aborted) {
          setState({ history: data });
        }
      })
      .catch((e) => {
        if (!c.signal.aborted) setState({ error: errorMessage(e, "加载失败") });
      });
    return () => c.abort();
  }, [seq, accountId, page, hasTarget]);

  function refresh() {
    setState({});
    setSeq((n) => n + 1);
  }

  async function executePendingConfirm() {
    if (!pendingConfirm || busy) return;
    setBusy(true);
    try {
      const result = await requestJson<{ message: string }>(api, {
        method: "POST",
        body: JSON.stringify({
          ...pendingConfirm.body,
        }),
      });
      toast.success(result.message);
      setPendingConfirm(null);
      refresh();
    } catch (e) {
      toast.error(errorMessage(e, "操作失败"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageContainer
      pageTitle={history ? `${history.serial} · 同步与变更历史` : "商品历史"}
      pageDescription="查看账号的渠道同步历史和公开字段变更。"
      pageHeaderAction={
        <>
          <Link
            href="/dashboard/accounts"
            className={cn(buttonVariants({ variant: "outline" }))}
          >
            账号列表
          </Link>
          <Link
            href="/dashboard/xianyu?view=local"
            className={cn(buttonVariants({ variant: "outline" }))}
          >
            待审核商品
          </Link>
          <Link
            href="/dashboard/xianyu/sync"
            className={cn(buttonVariants({ variant: "outline" }))}
          >
            同步日志
          </Link>
          {hasTarget ? (
            <Button variant="outline" disabled={busy} onClick={refresh}>
              <Icons.refresh className={cn("size-4", busy && "animate-spin")} />
              刷新
            </Button>
          ) : null}
        </>
      }
    >
      <div className="space-y-4 text-sm">
        {!hasTarget ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Icons.history />
              </EmptyMedia>
              <EmptyTitle>请选择要查看的账号或闲鱼商品</EmptyTitle>
              <EmptyDescription>
                从账号列表的更多操作进入商品历史。
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : error ? (
          <Alert variant="destructive">
            <Icons.alertCircle className="size-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : !history ? (
          <XianyuOperationsSkeleton />
        ) : null}

        {history ? (
          <div
            aria-busy={busy || undefined}
            className={cn(
              "space-y-4 transition-opacity",
              busy && "opacity-60 delay-150",
            )}
          >
            <Card className="shadow-none">
              <CardHeader>
                <CardTitle className="text-base">
                  当前商品 ·{" "}
                  {history.archived
                    ? "已删除"
                    : history.current.status === 3
                      ? "已售"
                      : history.current.status === 1
                        ? "已上架"
                        : "已下架"}{" "}
                  ·{" "}
                  {channelLabel(history.publication ?? history.links[0]?.state)}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <FieldsPreview item={history.current} />
                {history.links.length > 0 ? (
                  <div className="border-border space-y-1.5 border-t pt-3 text-xs">
                    {history.links.map((l) => (
                      <Link
                        className="text-primary block underline underline-offset-2"
                        key={l.itemId}
                        href={"/dashboard/xianyu/sync?accountId=" + history.id}
                      >
                        {l.shop} · 闲鱼 {l.itemId} · {channelLabel(l.state)} ·
                        同步日志
                      </Link>
                    ))}
                  </div>
                ) : null}
              </CardContent>
            </Card>

            {history.events.length === 0 ? (
              <Empty className="border">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <Icons.history />
                  </EmptyMedia>
                  <EmptyTitle>暂无变更记录</EmptyTitle>
                  <EmptyDescription>
                    当前商品还没有历史同步或编辑快照记录。
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              history.events.map((e) => (
                <Card key={e.id} className="py-0 shadow-none">
                  <CardContent className="space-y-2 p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong>{e.action}</strong>
                      <Badge variant="secondary">
                        {channelLabel(e.result)}
                      </Badge>
                      <span className="text-muted-foreground text-xs">
                        {new Date(e.createdAt).toLocaleString()} ·{" "}
                        {e.source === "sync"
                          ? "闲鱼同步"
                          : e.source === "admin"
                            ? "管理后台"
                            : "开放平台"}{" "}
                        · {e.name ?? (e.actor ? `成员 ${e.actor}` : "系统")}{" "}
                        {e.deviceId?.slice(0, 8)}
                      </span>
                    </div>
                    <details className="text-xs">
                      <summary className="text-muted-foreground cursor-pointer">
                        查看记录{e.restore ? "与恢复预览" : ""}
                      </summary>
                      {e.restore ? (
                        <div className="bg-muted my-3 space-y-3 rounded-lg p-3">
                          <strong>变更前的公开字段</strong>
                          <FieldsPreview item={e.restore} />
                          <Button
                            size="sm"
                            disabled={
                              busy ||
                              history.archived ||
                              history.current.status === 3
                            }
                            onClick={() =>
                              setPendingConfirm({
                                title: "恢复历史字段",
                                description:
                                  "确认恢复以上标题、描述、售价和图片？已关联的闲鱼商品也会同步，销售状态不会从历史版本恢复。",
                                body: {
                                  action: "restore",
                                  accountId: history.id,
                                  eventId: e.id,
                                  version: history.current.version,
                                },
                              })
                            }
                          >
                            恢复这四项字段
                          </Button>
                        </div>
                      ) : null}
                      <pre className="bg-muted mt-2 overflow-auto rounded-md p-2 whitespace-pre-wrap break-all">
                        {JSON.stringify(e.detail, null, 2)}
                      </pre>
                    </details>
                  </CardContent>
                </Card>
              ))
            )}

            <div className="flex items-center justify-between pt-1">
              <Button
                size="sm"
                variant="outline"
                disabled={busy || page === 1}
                onClick={() => {
                  setState({});
                  setPage(page - 1);
                }}
              >
                上一页
              </Button>
              <span className="text-muted-foreground text-xs">
                第 {page} 页
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={busy || !history.more}
                onClick={() => {
                  setState({});
                  setPage(page + 1);
                }}
              >
                下一页
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      <AlertModal
        isOpen={Boolean(pendingConfirm)}
        loading={busy}
        title={pendingConfirm?.title}
        description={pendingConfirm?.description}
        confirmLabel="确认执行"
        variant={pendingConfirm?.destructive ? "destructive" : "default"}
        onClose={() => setPendingConfirm(null)}
        onConfirm={() => void executePendingConfirm()}
      />
    </PageContainer>
  );
}

export function XianyuOperationsSkeleton() {
  return (
    <div role="status" aria-label="商品历史加载中" className="space-y-4">
      <Card className="shadow-none">
        <CardHeader>
          <Skeleton className="h-5 w-52" />
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex gap-3">
            <Skeleton className="size-16 shrink-0 rounded-lg" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-3.5 w-full" />
            </div>
          </div>
          <Skeleton className="h-3.5 w-64" />
        </CardContent>
      </Card>
      {Array.from({ length: 3 }).map((_, index) => (
        <Card key={index} className="py-0 shadow-none">
          <CardContent className="space-y-2 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-5 w-14 rounded-full" />
              <Skeleton className="h-3.5 w-48" />
            </div>
            <Skeleton className="h-3.5 w-28" />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
