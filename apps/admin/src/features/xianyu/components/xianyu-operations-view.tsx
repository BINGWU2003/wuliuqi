"use client";

import type { mappingReview, productHistory } from "@wuliuqi/domain";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Icons } from "@/components/icons";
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
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { channelLabel } from "@/lib/channel-label";
import { requestJson } from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";
import { cn } from "@/lib/utils";

type History = Awaited<ReturnType<typeof productHistory>>;
type Review = Awaited<ReturnType<typeof mappingReview>>;

const api = "/api/xianyu/operations";
const mappingPrefix = "/dashboard/xianyu/operations?productId=";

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

export function XianyuOperationsView({
  accountId,
  productId,
}: {
  accountId?: string;
  productId?: string;
}) {
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [seq, setSeq] = useState(0);
  const [state, setState] = useState<{
    history?: History;
    review?: Review;
    error?: string;
  }>({});
  const [busy, setBusy] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<{
    title: string;
    description: string;
    body: object;
    destructive?: boolean;
  } | null>(null);

  const { review, history, error } = state;
  const hasTarget = Boolean(accountId || productId);

  useEffect(() => {
    if (!hasTarget) return;
    const c = new AbortController();
    const params = productId
      ? new URLSearchParams({ productId, q: query })
      : new URLSearchParams({ accountId: accountId ?? "", page: String(page) });
    requestJson<History | Review>(`${api}?${params}`, { signal: c.signal })
      .then((data) => {
        if (!c.signal.aborted) {
          setState("candidates" in data ? { review: data } : { history: data });
        }
      })
      .catch((e) => {
        if (!c.signal.aborted) setState({ error: errorMessage(e, "加载失败") });
      });
    return () => c.abort();
  }, [seq, accountId, productId, page, query, hasTarget]);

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
          productId,
          version: review?.version,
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

  const askAlign = (source: string, name: string) =>
    setPendingConfirm({
      title: "确认覆盖同步内容",
      description: `确认以「${name}」的标题、描述、图片及所示售价覆盖后台和全部店铺？将沿用闲鱼当前${review?.status === 22 ? "在售" : "下架"}状态。`,
      body: { action: "align", source },
    });

  return (
    <PageContainer
      pageTitle={
        history
          ? `${history.serial} · 同步与变更历史`
          : review
            ? `店铺关联 · 管家商品 ${review.productId}`
            : "闲鱼操作与映射"
      }
      pageDescription="查看单个账号的渠道同步历史，或核对管家商品与后台账号的多店铺关联映射。"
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
            导入记录
          </Link>
          <Link
            href="/dashboard/xianyu/sync"
            className={cn(buttonVariants({ variant: "outline" }))}
          >
            同步中心
          </Link>
          {hasTarget ? (
            <Button variant="outline" disabled={busy} onClick={refresh}>
              <Icons.refresh className="size-4" />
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
                可从账号列表点击「闲鱼状态」进入商品历史，或在闲鱼导入记录中点击「管理关联」核对多店铺映射。
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : error ? (
          <Alert variant="destructive">
            <Icons.alertCircle className="size-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : !history && !review ? (
          <div className="space-y-3">
            <Skeleton className="h-36 w-full rounded-xl" />
            <Skeleton className="h-28 w-full rounded-xl" />
          </div>
        ) : null}

        {history ? (
          <>
            <Card className="shadow-none">
              <CardHeader>
                <CardTitle className="text-base">
                  当前商品 ·{" "}
                  {history.archived
                    ? "回收站"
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
                        href={mappingPrefix + l.productId}
                      >
                        {l.shop} · 闲鱼 {l.itemId} · {channelLabel(l.state)} ·
                        管理关联
                      </Link>
                    ))}
                  </div>
                ) : null}
              </CardContent>
            </Card>

            {history.events.length === 0 ? (
              <Card className="shadow-none">
                <CardContent className="text-muted-foreground py-8 text-center">
                  暂无变更记录
                </CardContent>
              </Card>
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
          </>
        ) : null}

        {review ? (
          <>
            <Card className="shadow-none">
              <CardContent className="space-y-1.5 pt-5 text-sm">
                <p>
                  当前有 <strong>{review.rows.length}</strong> 家店铺，闲鱼状态{" "}
                  <Badge variant="secondary">
                    {review.status === 22
                      ? "在售"
                      : `非在售（${review.status}）`}
                  </Badge>
                  。关联按管家商品整体处理，内容不同时可选择一个来源统一全部店铺。
                </p>
                {review.previous.length > 0 ? (
                  <p className="text-muted-foreground text-xs">
                    原关联的闲鱼编号：{review.previous.join("、")}
                  </p>
                ) : null}
              </CardContent>
            </Card>

            <div className="grid gap-4 md:grid-cols-2">
              {review.owners.map((a) => (
                <Card key={a.id} className="shadow-none">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm">
                      <Link
                        className="text-primary underline underline-offset-2"
                        href={`/dashboard/xianyu/operations?accountId=${a.id}`}
                      >
                        后台 · {a.serial} · 历史记录
                      </Link>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <FieldsPreview item={a} />
                    {review.owners.length === 1 ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => askAlign("local", `后台 ${a.serial}`)}
                      >
                        以后台为准
                      </Button>
                    ) : null}
                  </CardContent>
                </Card>
              ))}

              {review.rows.map((r) => (
                <Card key={r.itemId} className="shadow-none">
                  <CardHeader className="pb-3">
                    <CardTitle className="flex items-center gap-2 text-sm">
                      <span>
                        {r.shop.name} · {r.itemId}
                      </span>
                      {!r.shop.valid ? (
                        <Badge variant="destructive">授权失效</Badge>
                      ) : null}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <FieldsPreview
                      item={{ ...r.remote, price: r.remote.priceCents / 100 }}
                    />
                    {review.owners.length === 1 ? (
                      <Button
                        size="sm"
                        disabled={busy}
                        variant="outline"
                        onClick={() => askAlign(r.shop.id, r.shop.name)}
                      >
                        以该店铺为准
                      </Button>
                    ) : null}
                  </CardContent>
                </Card>
              ))}
            </div>

            {review.owners.length > 0 ? (
              <div>
                <Button
                  size="sm"
                  disabled={busy}
                  variant="destructive"
                  onClick={() =>
                    setPendingConfirm({
                      title: "解除店铺关联",
                      description:
                        "确认解除全部店铺关联并清除原账号的闲鱼链接？此操作不会删除商品。",
                      body: { action: "unbind" },
                      destructive: true,
                    })
                  }
                >
                  <Icons.unlink className="size-4" />
                  解除关联
                </Button>
              </div>
            ) : null}

            <Card className="shadow-none">
              <CardHeader>
                <CardTitle className="text-base">选择关联账号</CardTitle>
                <CardDescription>
                  相似度仅对比标题。请核对编号、图片和售价，改绑或解绑前需先在两端下架。
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <form
                  className="flex flex-wrap gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const query = new FormData(e.currentTarget).get("q");
                    setQuery(typeof query === "string" ? query.trim() : "");
                    refresh();
                  }}
                >
                  <Input
                    name="q"
                    defaultValue={query}
                    maxLength={100}
                    className="min-w-0 flex-1"
                    placeholder="搜索后台 ID、编号或标题，留空查看相似商品"
                  />
                  <Button disabled={busy} variant="secondary">
                    查找
                  </Button>
                </form>

                {review.candidates.length === 0 ? (
                  <p className="text-muted-foreground text-sm">
                    没有匹配账号，可输入编号搜索。
                  </p>
                ) : (
                  <div className="divide-border divide-y">
                    {review.candidates.map((c) => (
                      <div
                        key={c.id}
                        className="space-y-2 py-3 first:pt-0 last:pb-0"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <Badge variant="outline" className="font-mono">
                              {c.serial}
                            </Badge>
                            <span>ID {c.id}</span>
                            <Badge variant="secondary">
                              标题相似度 {c.score}%
                            </Badge>
                            <Badge variant="outline">
                              {c.status === 1 ? "已上架" : "已下架"}
                            </Badge>
                          </div>
                          <Button
                            size="sm"
                            disabled={busy || c.occupied}
                            onClick={() =>
                              setPendingConfirm({
                                title: "确认绑定商品关联",
                                description: `确认把管家商品 ${review.productId} 的全部店铺关联至 ${c.serial}？将替换原关联，差异需要核对。`,
                                body: {
                                  action: "bind",
                                  accountId: c.id,
                                  accountVersion: c.version,
                                },
                              })
                            }
                          >
                            {c.occupied
                              ? "已有其他关联"
                              : review.owners.length
                                ? "重新关联"
                                : "确认关联"}
                          </Button>
                        </div>
                        <FieldsPreview item={c} />
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </>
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
