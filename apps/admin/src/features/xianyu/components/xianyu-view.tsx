"use client";

import type {
  createStagedDraft,
  listPublications,
  stageListings,
  stagedListings,
} from "@wuliuqi/domain";
import type { AccountAttributes } from "@wuliuqi/types";
import Link from "next/link";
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
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
  | {
      view: "publications";
      result: {
        enabled: boolean;
        list: Awaited<ReturnType<typeof listPublications>>;
      };
    }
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
  pending: "待完善",
  draft: "本地草稿",
};

const sources: Record<number, string> = {
  11: "闲管家",
  12: "闲鱼 App",
  21: "淘宝搬家",
  91: "ERP",
};

const progressLabels: Record<string, string> = {
  queued: "等待提交",
  running: "处理中",
  creating: "正在创建",
  pending: "等待平台确认",
  confirmed: "已确认",
  failed: "失败",
  conflict: "待核对",
  unknown: "创建结果未知",
};

const endpoint = "/api/xianyu";

export function XianyuView({
  mock,
  initialView = "catalog",
}: {
  mock: boolean;
  initialView?: Data["view"];
}) {
  const [batch, setBatch] = useState<BatchProgress>();
  const [batchRunning, setBatchRunning] = useState(false);
  const stop = useRef(false);
  const [suggestions, setSuggestions] = useState<
    Record<string, AccountAttributes>
  >({});
  const [view, setView] = useState<Data["view"]>(initialView);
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
    setSuggestions({});
    setData(undefined);
    setDetail(undefined);
    setError("");
    setPage(number);
    setView(next);
    setRevision((v) => v + 1);
  }

  useEffect(() => {
    const controller = new AbortController();
    const url = `${endpoint}?view=${view}&page=${page}`;
    requestJson<Data>(url, { signal: controller.signal })
      .then((value) => {
        if (!controller.signal.aborted) setData(value);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(errorMessage(e, "加载失败"));
      });
    return () => controller.abort();
  }, [view, page, revision]);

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
          toast.success("导入完成，请在导入记录中核对");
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

  function draft(itemId: string, version: string) {
    void run(async () => {
      const result = await requestJson<
        Awaited<ReturnType<typeof createStagedDraft>>
      >(endpoint, {
        method: "POST",
        body: JSON.stringify({
          action: "draft",
          itemId,
          version,
          suggestions: suggestions[itemId],
        }),
      });
      toast.success(`${result.serialNumber} 已保存为下架账号`);
      change("local");
    });
  }

  const batchPercent =
    batch && batch.total > 0
      ? Math.round((batch.processed / batch.total) * 100)
      : 0;

  return (
    <PageContainer
      pageTitle="闲鱼商品管理"
      pageDescription="核对闲鱼授权店铺商品、执行批量导入到本地草稿及追踪发布记录。"
      pageHeaderAction={
        <>
          <Link
            href="/dashboard/xianyu/sync"
            className={cn(buttonVariants({ variant: "outline" }))}
          >
            <Icons.refresh className="size-4" />
            同步中心
          </Link>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => change(view, page)}
          >
            <Icons.refresh
              className={cn("size-4", !data && !error && "animate-spin")}
            />
            刷新
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {mock ? (
          <Alert>
            <Icons.info className="size-4" />
            <AlertDescription>
              本地模拟模式 · 闲鱼和 AI
              属性提取均使用本机模拟，模拟店铺商品仅保存在当前服务进程中。
            </AlertDescription>
          </Alert>
        ) : null}

        <Tabs
          value={view}
          onValueChange={(next) => {
            if (
              next === "catalog" ||
              next === "local" ||
              next === "publications"
            ) {
              change(next);
            }
          }}
        >
          <TabsList>
            <TabsTrigger value="catalog" disabled={busy}>
              闲鱼商品
            </TabsTrigger>
            <TabsTrigger value="local" disabled={busy}>
              导入记录
            </TabsTrigger>
            <TabsTrigger value="publications" disabled={busy}>
              发布记录
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {error ? (
          <Alert variant="destructive">
            <Icons.alertCircle className="size-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : !data ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-28 w-full rounded-xl" />
            ))}
          </div>
        ) : null}

        {data?.view === "publications" ? (
          <div className="space-y-3">
            <p className="text-muted-foreground text-sm">
              {data.result.enabled ? "已启用闲鱼写入" : "闲鱼写入未启用"} · 最近
              100 个账号的最新状态
            </p>
            {data.result.list.map((row) => (
              <Card key={row.id} className="py-0 shadow-none">
                <CardContent className="flex flex-wrap items-center gap-3 p-4 text-sm">
                  <Link
                    className="text-primary font-mono font-medium underline underline-offset-4"
                    href={
                      row.archived
                        ? "/dashboard/accounts/recycle"
                        : `/dashboard/accounts?edit=${row.id}`
                    }
                  >
                    {row.serial}
                    {row.archived ? " · 回收站" : ""}
                  </Link>
                  <Badge variant="outline">
                    {row.target === 1 ? "上架及更新" : "停止销售"}
                  </Badge>
                  <Badge
                    variant={
                      row.state === "failed" || row.state === "unknown"
                        ? "destructive"
                        : "secondary"
                    }
                  >
                    {progressLabels[row.state] ?? row.state}
                  </Badge>
                  {row.productId ? (
                    <span className="text-muted-foreground font-mono text-xs">
                      管家 {row.productId}
                    </span>
                  ) : null}
                  <span className="text-muted-foreground flex-1 text-xs">
                    {row.message}
                  </span>

                  {(row.state === "unknown" ||
                    (row.stale &&
                      ["creating", "pending", "running"].includes(
                        row.state,
                      ))) && (
                    <form
                      className="flex w-full flex-wrap items-center gap-2 pt-2"
                      onSubmit={(event) => {
                        event.preventDefault();
                        const productId =
                          new FormData(event.currentTarget).get("productId") ||
                          undefined;
                        void run(async () => {
                          await requestJson(endpoint, {
                            method: "POST",
                            body: JSON.stringify({
                              action: "recover",
                              accountId: row.id,
                              version: row.version,
                              productId,
                            }),
                          });
                          toast.success("任务已恢复，请核对后重新提交");
                          change("publications");
                        });
                      }}
                    >
                      {!row.productId && row.state !== "running" ? (
                        <Input
                          aria-label="已核实的管家商品 ID"
                          className="w-56"
                          name="productId"
                          required
                          pattern="[1-9][0-9]{0,18}"
                          placeholder="已核实的管家商品 ID"
                        />
                      ) : null}
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busy || !data.result.enabled}
                      >
                        恢复任务
                      </Button>
                      <span className="text-muted-foreground text-xs">
                        仅恢复为待提交，不自动重发
                      </span>
                    </form>
                  )}

                  {["queued", "failed", "pending"].includes(row.state) ? (
                    <Button
                      size="sm"
                      disabled={busy || !data.result.enabled}
                      variant="outline"
                      onClick={() =>
                        void run(async () => {
                          await requestJson(endpoint, {
                            method: "POST",
                            body: JSON.stringify({
                              action: "publication",
                              mode: row.state === "pending" ? "check" : "retry",
                              accountId: row.id,
                              version: row.version,
                            }),
                          });
                          change("publications");
                        })
                      }
                    >
                      {row.state === "pending" ? "核对结果" : "重新提交"}
                    </Button>
                  ) : null}
                </CardContent>
              </Card>
            ))}
            {data.result.list.length === 0 ? (
              <Card className="shadow-none">
                <CardContent className="text-muted-foreground py-10 text-center text-sm">
                  暂无发布记录
                </CardContent>
              </Card>
            ) : null}
          </div>
        ) : null}

        {data?.view === "catalog" ? (
          <div className="space-y-4">
            <Card className="shadow-none">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">批量扫描与导入</CardTitle>
                <CardDescription>
                  扫描近六个月修改的商品（最多 10,000
                  件），仅写入本地草稿，不会自动上架。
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
                      {shop.valid ? "授权有效" : "授权失效"}
                    </Badge>
                  </div>
                ))
              ) : (
                <p className="text-muted-foreground text-sm">暂无授权店铺</p>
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
                              查看发布配置参考
                            </summary>
                            <p className="text-muted-foreground my-2 text-xs">
                              请核对类目、属性、店铺和发货区域。仅供配置
                              XIANYU_PUBLISH_PROFILE，不会自动应用。
                            </p>
                            <pre className="bg-muted overflow-x-auto rounded-md p-3 text-xs">
                              {JSON.stringify(detail.profile, null, 2)}
                            </pre>
                          </details>
                        ) : null}

                        {detail.listings.length === 0 ? (
                          <p className="text-muted-foreground">暂无发布记录</p>
                        ) : null}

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
                          导入并核对关联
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
                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    <Link
                      className="text-primary underline underline-offset-2"
                      href={`/dashboard/xianyu/operations?productId=${row.productId}`}
                    >
                      管理关联 · 相似商品与多店铺核对
                    </Link>
                    {row.accountId ? (
                      <Link
                        className="text-primary underline underline-offset-2"
                        href={
                          row.archived
                            ? "/dashboard/accounts/recycle"
                            : `/dashboard/accounts?edit=${row.accountId}`
                        }
                      >
                        {row.archived ? "已移入回收站" : "查看账号"}{" "}
                        {row.serialNumber}
                      </Link>
                    ) : null}
                  </div>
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
                        链接重复或两端内容不同，已保留本地数据。请核对店铺关联或前往同步中心裁决。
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
                        {mock
                          ? "本机模拟可识别“传说皮肤共32把”这类描述，字段名须与后台一致。商品文本不会发送到外部模型。"
                          : "点击“AI 补充属性”后，标题、描述和待补字段定义会发送给后台配置的模型服务。请核对建议后再建草稿。"}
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
                          onClick={() => draft(row.itemId, row.version)}
                        >
                          确认为 CODM 并创建下架草稿
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            ))}
          </div>
        ) : null}

        {data &&
        data.view !== "publications" &&
        data.result.list.length === 0 ? (
          <Card className="shadow-none">
            <CardContent className="text-muted-foreground py-10 text-center text-sm">
              {view === "catalog"
                ? "暂无闲鱼商品"
                : "暂无导入记录，请先在闲鱼商品详情中导入。"}
            </CardContent>
          </Card>
        ) : null}

        {data && data.view !== "publications" ? (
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
