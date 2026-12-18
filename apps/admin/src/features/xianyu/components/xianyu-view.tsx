"use client";

import type { stageListings, stagedListings } from "@wuliuqi/domain";
import type { AccountAttributes } from "@wuliuqi/types";
import { AccountDialog } from "@/features/accounts/components/account-dialog";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Icons } from "@/components/icons";
import PageContainer from "@/components/layout/page-container";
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
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { XianyuSyncView } from "./xianyu-sync-view";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";

import { requestJson } from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";
import { formatDate, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { catalog, preview } from "@/lib/xianyu";
import {
  importCatalog,
  type BatchItem,
  type BatchProgress,
} from "@/lib/xianyu-batch";

type Data =
  | { view: "catalog"; result: Awaited<ReturnType<typeof catalog>> }
  | { view: "local"; result: Awaited<ReturnType<typeof stagedListings>> };

type Detail = Awaited<ReturnType<typeof preview>>;

const statuses: Record<number, string> = {
  [-1]: "已删除",
  21: "待发布",
  22: "销售中",
  23: "已售罄",
  31: "手动下架",
  33: "售出下架",
  36: "自动下架",
};

const states: Record<string, string> = {
  matched: "已关联",
  offline: "已停止销售",
  conflict: "待核对",
  pending: "待审核",
  ignored: "已忽略",
  draft: "本地草稿",
};

const sources: Record<number, string> = {
  11: "闲管家",
  12: "闲鱼 App",
  21: "淘宝搬家",
  91: "ERP",
};

const endpoint = "/api/xianyu";

export function XianyuView({
  initialView = "local",
}: {
  initialView?: Data["view"];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlViewParam = searchParams.get("view");
  const view: Data["view"] =
    urlViewParam === "catalog"
      ? "catalog"
      : urlViewParam === "local"
        ? "local"
        : initialView;
  const [review, setReview] =
    useState<React.ComponentProps<typeof AccountDialog>["review"]>();
  const [ignored, setIgnored] = useState(false);
  const [shopId, setShopId] = useState("");
  const [batch, setBatch] = useState<BatchProgress>();
  const [batchRunning, setBatchRunning] = useState(false);
  const stop = useRef(false);
  const [suggestions, setSuggestions] = useState<
    Record<string, AccountAttributes>
  >({});
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState<Data>();
  const [detail, setDetail] = useState<Detail>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(
    () => () => {
      stop.current = true;
    },
    [],
  );

  function change(next: Data["view"], number = 1) {
    if (next !== view) {
      router.push(
        next === "catalog"
          ? "/dashboard/xianyu?view=catalog"
          : "/dashboard/xianyu",
      );
      return;
    }
    setSuggestions({});
    setData(undefined);
    setDetail(undefined);
    setError("");
    setPage(number);
    setRevision((v) => v + 1);
  }

  useEffect(() => {
    const controller = new AbortController();
    const url = `${endpoint}?view=${view}&page=${page}${ignored ? "&ignored=1" : ""}${shopId ? "&shopId=" + shopId : ""}`;
    requestJson<Data>(url, { signal: controller.signal })
      .then((value) => {
        if (!controller.signal.aborted) setData(value);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(errorMessage(e, "加载失败"));
      });
    return () => controller.abort();
  }, [view, page, revision, ignored, shopId]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
    } catch (e) {
      toast.error(errorMessage(e, "操作失败"));
    } finally {
      setBusy(false);
    }
  }

  function show(id: string) {
    if (detail?.productId === id) {
      setDetail(undefined);
      return;
    }
    void run(async () =>
      setDetail(
        await requestJson<Detail>(`${endpoint}?view=detail&productId=${id}`),
      ),
    );
  }

  function stage(value: Detail) {
    void run(async () => {
      const records = await requestJson<
        Awaited<ReturnType<typeof stageListings>>
      >(endpoint, {
        method: "POST",
        body: JSON.stringify({
          action: "stage",
          productId: value.productId,
          updated: value.updated,
        }),
      });
      for (const row of records) {
        toast.success(
          [row.serialNumber, states[row.state], row.differences.join("、")]
            .filter(Boolean)
            .join(" · "),
        );
      }
      change("local");
    });
  }

  function batchImport(retry?: BatchItem[]) {
    stop.current = false;
    setBatchRunning(true);
    setBatch(undefined);
    void run(async () => {
      try {
        const result = await importCatalog(
          (p) =>
            retry
              ? Promise.resolve({
                  list: retry.slice((p - 1) * 100, p * 100),
                  count: retry.length,
                })
              : requestJson(`${endpoint}?view=batch&page=${p}`),
          async (item) => {
            const rows = await requestJson<
              Awaited<ReturnType<typeof stageListings>>
            >(endpoint, {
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
          () => stop.current,
        );
        if (!stop.current && !result.partial && !result.failures.length) {
          toast.success("导入完成，请在待审核商品中核对");
        }
      } finally {
        setBatchRunning(false);
      }
    });
  }

  function suggest(itemId: string, version: string) {
    void run(async () => {
      const result = await requestJson<AccountAttributes>(endpoint, {
        method: "POST",
        body: JSON.stringify({ action: "suggest", itemId, version }),
      });
      setSuggestions((prev) => ({ ...prev, [itemId]: result }));
      if (!Object.keys(result).length) toast.info("没有识别出更多可靠属性");
    });
  }

  const batchPercent =
    batch && batch.total > 0
      ? Math.round((batch.processed / batch.total) * 100)
      : 0;

  return (
    <PageContainer
      pageTitle={view === "local" ? "待审核商品" : "店铺管理"}
      pageDescription="首次入库需人工审核，关联后自动同步公开信息。"
      pageHeaderAction={
        <>
          <Link
            href="/dashboard/xianyu/sync"
            className={cn(buttonVariants({ variant: "outline" }))}
          >
            <Icons.refresh className="size-4" />
            同步日志
          </Link>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => change(view, page)}
          >
            <Icons.refresh
              className={cn(
                "size-4",
                (busy || (!data && !error)) && "animate-spin",
              )}
            />
            刷新
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {view === "catalog" && <XianyuSyncView settingsOnly />}
        {error ? (
          <Alert variant="destructive">
            <Icons.alertCircle className="size-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : !data ? (
          <XianyuListSkeleton />
        ) : null}

        {data?.view === "catalog" ? (
          <div
            aria-busy={busy || undefined}
            className={cn(
              "space-y-4 transition-opacity",
              busy && "opacity-60 delay-150",
            )}
          >
            <Card className="shadow-none">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">批量扫描与导入</CardTitle>
                <CardDescription>
                  扫描近六个月修改的商品（最多 10,000
                  件），仅加入待审核列表，不会自动上架。
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap items-center gap-3">
                  {batchRunning ? (
                    <Button
                      variant="outline"
                      onClick={() => {
                        stop.current = true;
                      }}
                    >
                      停止导入
                    </Button>
                  ) : (
                    <Button
                      disabled={busy || !data.result.count}
                      onClick={() => batchImport()}
                    >
                      <Icons.download className="size-4" />
                      批量导入
                    </Button>
                  )}
                </div>

                {batch ? (
                  <div className="space-y-2">
                    <Progress value={batchPercent} />
                    <p className="text-sm">
                      已处理{" "}
                      <strong className="tabular-nums">
                        {batch.processed}
                      </strong>{" "}
                      / <strong className="tabular-nums">{batch.total}</strong>{" "}
                      · 待核对{" "}
                      <span className="tabular-nums">{batch.conflicts}</span> ·
                      失败{" "}
                      <span className="tabular-nums">
                        {batch.failures.length}
                      </span>
                      {!batchRunning && batch.processed < batch.total
                        ? " · 尚未全部导入"
                        : ""}
                    </p>
                    {batch.failures.length > 0 ? (
                      <details className="rounded-lg border p-3 text-sm">
                        <summary className="cursor-pointer font-medium">
                          查看失败项 ({batch.failures.length})
                        </summary>
                        <div className="mt-2 max-h-48 space-y-1 overflow-y-auto text-xs">
                          {batch.failures.map(({ item, message }) => (
                            <p
                              key={item.product_id}
                              className="text-destructive"
                            >
                              {item.product_id} · {message}
                            </p>
                          ))}
                        </div>
                        <Button
                          className="mt-3"
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() =>
                            batchImport(batch.failures.map((f) => f.item))
                          }
                        >
                          重试失败项
                        </Button>
                      </details>
                    ) : null}
                  </div>
                ) : null}
              </CardContent>
            </Card>

            <div className="flex flex-wrap gap-2.5">
              {data.result.shops.length > 0 ? (
                data.result.shops.map((shop) => (
                  <div
                    className="bg-card flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm"
                    key={shop.id}
                  >
                    <Icons.store className="text-muted-foreground size-4" />
                    <span className="font-medium">{shop.name}</span>
                    <Badge variant={shop.valid ? "secondary" : "destructive"}>
                      {shop.valid ? "授权有效" : "授权失效"} ·{" "}
                      {shop.template ? "模板 " + shop.template : "未设置模板"}
                    </Badge>
                  </div>
                ))
              ) : (
                <Empty className="border py-5">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <Icons.store />
                    </EmptyMedia>
                    <EmptyTitle>暂无授权店铺</EmptyTitle>
                    <EmptyDescription>
                      请先在闲鱼管家完成店铺授权，授权后即可同步商品与模板。
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              )}
            </div>

            <div className="space-y-3">
              {data.result.list.map((item) => (
                <Card key={item.product_id} className="py-0 shadow-none">
                  <CardContent className="p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <h2 className="text-sm font-medium break-words">
                          {item.title}
                        </h2>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <strong className="font-mono text-sm">
                            {formatPrice(item.price / 100)}
                          </strong>
                          <Badge variant="secondary">
                            {statuses[item.product_status] ?? "未知状态"}
                          </Badge>
                          <span className="text-muted-foreground">
                            {sources[item.source] ?? "其他来源"}
                          </span>
                          <span className="text-muted-foreground">
                            库存 {item.stock}
                          </span>
                        </div>
                        <p className="text-muted-foreground text-xs">
                          管家 ID {item.product_id} ·{" "}
                          {formatDate(
                            new Date(item.update_time * 1000).toISOString(),
                          )}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => show(item.product_id)}
                      >
                        {detail?.productId === item.product_id
                          ? "收起详情"
                          : "查看详情"}
                      </Button>
                    </div>

                    {detail?.productId === item.product_id ? (
                      <div className="border-border mt-4 space-y-4 border-t pt-4 text-sm">
                        {detail.profile ? (
                          <details className="rounded-lg border p-3">
                            <summary className="cursor-pointer font-medium">
                              查看并保存发布模板
                            </summary>
                            <p className="text-muted-foreground my-2 text-xs">
                              请核对类目、属性和发货地区。保存后会替换该店铺的发布模板。
                            </p>
                            <pre className="bg-muted overflow-x-auto rounded-md p-3 text-xs">
                              {JSON.stringify(detail.profile, null, 2)}
                            </pre>
                          </details>
                        ) : null}

                        {detail.listings.length === 0 ? (
                          <Empty className="border py-5">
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
                        ) : null}

                        {detail.listings.map(({ shop }) =>
                          shop?.valid ? (
                            <Button
                              key={shop.id}
                              variant="outline"
                              disabled={busy}
                              onClick={() =>
                                run(async () => {
                                  await requestJson(endpoint, {
                                    method: "POST",
                                    body: JSON.stringify({
                                      action: "template",
                                      productId: detail.productId,
                                      shopId: shop.id,
                                      updated: detail.updated,
                                    }),
                                  });
                                  change("catalog", page);
                                  toast.success(
                                    shop.name + " 的发布模板已保存",
                                  );
                                })
                              }
                            >
                              设为「{shop.name}」的发布模板
                            </Button>
                          ) : null,
                        )}
                        {detail.listings.map((row, index) => (
                          <div
                            className="bg-muted/40 space-y-2 rounded-lg border p-3"
                            key={index}
                          >
                            <div className="font-medium">
                              {row.shop?.name ?? "店铺未匹配"} · 闲鱼 ID{" "}
                              {row.itemId || "未发布"}
                            </div>
                            <p>{row.title}</p>
                            <p className="text-muted-foreground whitespace-pre-wrap break-words text-xs">
                              {row.description}
                            </p>
                            <div className="flex flex-wrap gap-3 text-xs">
                              {row.images.map((url, i) =>
                                /^https:\/\//i.test(url) ? (
                                  <a
                                    key={i}
                                    className="text-primary underline underline-offset-2"
                                    target="_blank"
                                    rel="noreferrer"
                                    href={url}
                                  >
                                    图片 {i + 1}
                                  </a>
                                ) : null,
                              )}
                            </div>
                          </div>
                        ))}

                        <Button
                          disabled={
                            busy ||
                            !detail.listings.length ||
                            detail.listings.some(
                              (row) => !row.shop?.valid || !row.itemId,
                            )
                          }
                          onClick={() => stage(detail)}
                        >
                          加入待审核
                        </Button>
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        ) : null}

        {data?.view === "local" ? (
          <div className="space-y-3">
            <div className="flex gap-2">
              <Button
                variant={ignored ? "outline" : "default"}
                onClick={() => {
                  setIgnored(false);
                  setPage(1);
                }}
              >
                待审核
              </Button>
              <Button
                variant={ignored ? "default" : "outline"}
                onClick={() => {
                  setIgnored(true);
                  setPage(1);
                }}
              >
                已忽略
              </Button>
              <select
                className="bg-background rounded-md border px-2 text-sm"
                value={shopId}
                onChange={(e) => {
                  setShopId(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">全部店铺</option>
                {data.result.shops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            {review && (
              <AccountDialog
                open
                review={review}
                onClose={() => {
                  setReview(undefined);
                  change("local", page);
                }}
              />
            )}
            {data.result.list.map((row) => (
              <Card key={row.itemId} className="py-0 shadow-none">
                <CardContent className="space-y-3 p-4 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant={
                        row.state === "conflict" ? "destructive" : "secondary"
                      }
                    >
                      {states[row.state]}
                    </Badge>
                    <h2 className="font-medium">{row.remote.title}</h2>
                    <strong className="font-mono">
                      {formatPrice(row.remote.priceCents / 100)}
                    </strong>
                  </div>
                  <p className="text-muted-foreground text-xs">
                    {row.shop} · 闲鱼 ID {row.itemId} ·{" "}
                    {statuses[row.remote.status]}
                  </p>
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        await requestJson(endpoint, {
                          method: "POST",
                          body: JSON.stringify({
                            action: "review",
                            mode: ignored ? "restore" : "ignore",
                            itemId: row.itemId,
                            version: row.version,
                          }),
                        });
                        change("local", page);
                      })
                    }
                  >
                    {ignored ? "取消忽略" : "忽略"}
                  </Button>
                  <details className="text-xs">
                    <summary className="text-muted-foreground cursor-pointer">
                      闲鱼描述及图片数量（{row.remote.images.length} 张）
                    </summary>
                    <p className="mt-2 whitespace-pre-wrap break-words">
                      {row.remote.description}
                    </p>
                  </details>

                  {row.state === "conflict" ? (
                    <Alert variant="destructive">
                      <Icons.warning className="size-4" />
                      <AlertDescription>
                        链接重复或两端内容不同，已保留本地数据。请核对店铺关联或前往同步日志处理。
                      </AlertDescription>
                    </Alert>
                  ) : null}

                  {row.state === "pending" &&
                  [21, 22, 31, 36].includes(row.remote.status) ? (
                    <div className="border-border space-y-3 border-t pt-3">
                      <div className="flex flex-wrap gap-1.5">
                        {data.result.definitions.map((field) => {
                          const ai = suggestions[row.itemId]?.[field.attrKey];
                          const value = row.attributes[field.attrKey] ?? ai;
                          if (value === undefined) return null;
                          return (
                            <Badge key={field.attrKey} variant="secondary">
                              {ai !== undefined ? "AI · " : ""}
                              {field.label}{" "}
                              {field.options.find((o) => o.value === value)
                                ?.label ?? value}
                            </Badge>
                          );
                        })}
                      </div>
                      <p className="text-muted-foreground text-xs">
                        {
                          "点击“AI 补充属性”后，标题、描述和待补字段定义会发送给后台配置的模型服务。请核对建议后再建草稿。"
                        }
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => suggest(row.itemId, row.version)}
                        >
                          <Icons.sparkles className="size-4" />
                          AI 补充属性
                        </Button>
                        {suggestions[row.itemId] ? (
                          <Button
                            size="sm"
                            disabled={busy}
                            variant="ghost"
                            onClick={() =>
                              setSuggestions((prev) => {
                                const next = { ...prev };
                                delete next[row.itemId];
                                return next;
                              })
                            }
                          >
                            清除 AI 建议
                          </Button>
                        ) : null}
                        <Button
                          size="sm"
                          disabled={busy}
                          onClick={() =>
                            setReview({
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
                                  ...suggestions[row.itemId],
                                },
                                ...(row.draft as object),
                                status:
                                  row.remote.status === 22 &&
                                  String(
                                    (row.draft as { status?: unknown } | null)
                                      ?.status,
                                  ) !== "2"
                                    ? "1"
                                    : "2",
                                xianyuUrl:
                                  "https://www.goofish.com/item?id=" +
                                  row.itemId,
                              },
                            })
                          }
                        >
                          审核入库
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            ))}
          </div>
        ) : null}

        {data && data.result.list.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Icons.product />
              </EmptyMedia>
              <EmptyTitle>
                {view === "catalog" ? "暂无闲鱼商品" : "暂无待审核商品"}
              </EmptyTitle>
              <EmptyDescription>
                {view === "catalog"
                  ? "闲鱼管家当前没有可展示的商品记录，可稍后点击刷新重试。"
                  : "请先在「闲鱼商品」列表中批量扫描或在详情中导入商品。"}
              </EmptyDescription>
            </EmptyHeader>
            {view === "local" ? (
              <EmptyContent>
                <Link
                  href="/dashboard/xianyu?view=catalog"
                  className={cn(buttonVariants({ size: "sm" }))}
                >
                  前往闲鱼商品
                  <Icons.arrowRight className="size-4" />
                </Link>
              </EmptyContent>
            ) : null}
          </Empty>
        ) : null}

        {data ? (
          <div className="flex items-center justify-between pt-1 text-sm">
            <span className="text-muted-foreground tabular-nums">
              共 {data.result.count} 条 · 第 {page} 页
            </span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={busy || page <= 1}
                onClick={() => change(view, page - 1)}
              >
                上一页
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={
                  busy ||
                  page * 20 >= data.result.count ||
                  (view === "catalog" && page >= 100)
                }
                onClick={() => change(view, page + 1)}
              >
                下一页
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </PageContainer>
  );
}

export function XianyuListSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div role="status" aria-label="闲鱼商品列表加载中" className="space-y-3">
      {Array.from({ length: count }).map((_, index) => (
        <Card key={index} className="py-0 shadow-none">
          <CardContent className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-4 w-3/4 max-w-md" />
                <div className="flex flex-wrap items-center gap-2">
                  <Skeleton className="h-4 w-16" />
                  <Skeleton className="h-5 w-14 rounded-full" />
                  <Skeleton className="h-3.5 w-20" />
                  <Skeleton className="h-3.5 w-14" />
                </div>
                <Skeleton className="h-3.5 w-48" />
              </div>
              <Skeleton className="h-8 w-20 rounded-md" />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
