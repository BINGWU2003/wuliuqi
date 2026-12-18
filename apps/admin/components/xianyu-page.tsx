"use client";

import type {
  stageListings,
  stagedListings,
  createStagedDraft,
  listPublications,
} from "@wuliuqi/domain";
import { Button } from "@wuliuqi/ui/components/button";
import { Badge } from "@wuliuqi/ui/components/badge";
import { toast } from "@wuliuqi/ui/components/sonner";
import { RefreshCw, Store } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useRef } from "react";
import {
  importCatalog,
  type BatchProgress,
  type BatchItem,
} from "@/lib/xianyu-batch";
import type { AccountAttributes } from "@wuliuqi/types";
import { requestJson } from "@/lib/client-api";
import { formatPrice, formatDate } from "@/lib/format";
import { errorMessage } from "@/lib/feedback";
import type { catalog, preview } from "@/lib/xianyu";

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
const endpoint = "/api/xianyu";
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

export function XianyuPage({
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
  useEffect(
    () => () => {
      stop.current = true;
    },
    [],
  );
  const [view, setView] = useState<Data["view"]>(initialView);
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState<Data>();
  const [detail, setDetail] = useState<Detail>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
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
    const url = endpoint + "?view=" + view + "&page=" + page;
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
        await requestJson<Detail>(endpoint + "?view=detail&productId=" + id),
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
      for (const row of records)
        toast.success(
          [row.serialNumber, states[row.state], row.differences.join("、")]
            .filter(Boolean)
            .join(" · "),
        );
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
          (page) =>
            retry
              ? Promise.resolve({
                  list: retry.slice((page - 1) * 100, page * 100),
                  count: retry.length,
                })
              : requestJson(endpoint + "?view=batch&page=" + page),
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
        if (!stop.current && !result.partial && !result.failures.length)
          toast.success("导入完成，请在导入记录中核对");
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
      toast.success(result.serialNumber + " 已保存为下架账号");
      change("local");
    });
  }
  return (
    <section className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">闲鱼管理</h1>
          <Link className="text-sm text-primary underline" href="/xianyu/sync">
            同步中心 · 冲突与设置
          </Link>
          <p className="mt-1 text-sm text-muted-foreground">
            核对店铺商品，导入操作仅写入本地。
          </p>
        </div>
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => change(view, page)}
        >
          <RefreshCw size={15} />
          刷新
        </Button>
      </div>
      <div className="flex gap-2">
        {(["catalog", "local", "publications"] as const).map((tab) => (
          <Button
            key={tab}
            variant={tab === view ? "default" : "outline"}
            disabled={busy}
            onClick={() => change(tab)}
          >
            {tab === "catalog"
              ? "闲鱼商品"
              : tab === "local"
                ? "导入记录"
                : "发布记录"}
          </Button>
        ))}
      </div>
      {error ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : !data ? (
        <p role="status">正在加载…</p>
      ) : null}
      {data?.view === "publications" && (
        <>
          <p className="text-sm text-muted-foreground">
            {data.result.enabled ? "已启用闲鱼写入" : "闲鱼写入未启用"} · 最近
            100 个账号的最新状态
          </p>
          {data.result.list.map((row) => (
            <article
              key={row.id}
              className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4 text-sm"
            >
              <Link
                className="underline"
                href={
                  row.archived
                    ? "/accounts/recycle"
                    : "/accounts/" + row.id + "/edit?game_key=codm"
                }
              >
                {row.serial}
                {row.archived ? " · 回收站" : ""}
              </Link>
              <span>{row.target === 1 ? "上架及更新" : "停止销售"}</span>
              <Badge variant="secondary">
                {progressLabels[row.state] ?? row.state}
              </Badge>
              <span>{row.productId}</span>
              <span>{row.message}</span>
              {(row.state === "unknown" ||
                (row.stale &&
                  ["creating", "pending", "running"].includes(row.state))) && (
                <form
                  className="flex w-full flex-wrap gap-2 items-center"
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
                  {!row.productId && row.state !== "running" && (
                    <input
                      aria-label="已核实的管家商品 ID"
                      className="rounded-md border p-2"
                      name="productId"
                      required
                      pattern="[1-9][0-9]{0,18}"
                      placeholder="已核实的管家商品 ID"
                    />
                  )}
                  <Button
                    variant="outline"
                    disabled={busy || !data.result.enabled}
                  >
                    恢复任务
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    仅恢复为待提交，不自动重发
                  </span>
                </form>
              )}
              {["queued", "failed", "pending"].includes(row.state) && (
                <Button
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
              )}
            </article>
          ))}
          {!data.result.list.length && (
            <p className="text-muted-foreground">暂无发布记录</p>
          )}
        </>
      )}
      {data?.view === "catalog" && (
        <>
          <div className="rounded-xl border bg-card p-4 space-y-3 text-sm">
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
                  批量导入
                </Button>
              )}
              <span className="text-muted-foreground">
                扫描近六个月修改的商品，最多 10,000
                件。请保持页面打开，不会自动上架。
              </span>
            </div>
            {batch && (
              <>
                <progress
                  className="w-full"
                  max={batch.total || 1}
                  value={batch.processed}
                />
                <p>
                  已处理 {batch.processed} / {batch.total} · 待核对{" "}
                  {batch.conflicts} · 失败 {batch.failures.length}
                  {!batchRunning && batch.processed < batch.total
                    ? " · 尚未全部导入"
                    : ""}
                </p>
                {batch.failures.length > 0 && (
                  <details>
                    <summary className="cursor-pointer">查看失败项</summary>
                    <div className="max-h-48 overflow-y-auto">
                      {batch.failures.map(({ item, message }) => (
                        <p key={item.product_id}>
                          {item.product_id} · {message}
                        </p>
                      ))}
                    </div>
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() =>
                        batchImport(batch.failures.map((f) => f.item))
                      }
                    >
                      重试失败项
                    </Button>
                  </details>
                )}
              </>
            )}
          </div>
          <div className="flex flex-wrap gap-3">
            {data.result.shops.length
              ? data.result.shops.map((shop) => (
                  <div
                    className="flex items-center gap-2 rounded-lg border bg-card px-4 py-3 text-sm"
                    key={shop.id}
                  >
                    <Store size={16} />
                    {shop.name}
                    <Badge variant={shop.valid ? "secondary" : "destructive"}>
                      {shop.valid ? "授权有效" : "授权失效"}
                    </Badge>
                  </div>
                ))
              : "暂无授权店铺"}
          </div>
          {data.result.list.map((item) => (
            <article
              className="rounded-xl border bg-card p-4"
              key={item.product_id}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <h2 className="break-words font-medium">{item.title}</h2>
                  <div className="my-2 flex flex-wrap items-center gap-2 text-sm">
                    <strong>{formatPrice(item.price / 100)}</strong>
                    <Badge variant="secondary">
                      {statuses[item.product_status] ?? "未知状态"}
                    </Badge>
                    <span>{sources[item.source] ?? "其他来源"}</span>
                    <span>库存 {item.stock}</span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    管家 ID {item.product_id} ·{" "}
                    {formatDate(
                      new Date(item.update_time * 1000).toISOString(),
                    )}
                  </p>
                </div>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => show(item.product_id)}
                >
                  {detail?.productId === item.product_id ? "收起" : "查看详情"}
                </Button>
              </div>
              {detail?.productId === item.product_id && (
                <div className="mt-4 space-y-4 border-t pt-4">
                  {detail.profile && (
                    <details className="text-sm">
                      <summary className="cursor-pointer">
                        查看发布配置参考
                      </summary>
                      <p className="my-2 text-muted-foreground">
                        请核对类目、属性、店铺和发货区域。仅供配置
                        XIANYU_PUBLISH_PROFILE，不会自动应用。
                      </p>
                      <pre className="overflow-x-auto rounded-md bg-muted p-3 text-xs">
                        {JSON.stringify(detail.profile)}
                      </pre>
                    </details>
                  )}
                  {detail.listings.length === 0 && <p>暂无发布记录</p>}
                  {detail.listings.map((row, index) => (
                    <div className="space-y-2 text-sm" key={index}>
                      <div className="font-medium">
                        {row.shop?.name ?? "店铺未匹配"} · 闲鱼 ID{" "}
                        {row.itemId || "未发布"}
                      </div>
                      <p>{row.title}</p>
                      <p className="whitespace-pre-wrap break-words">
                        {row.description}
                      </p>
                      <div className="flex flex-wrap gap-3">
                        {row.images.map((url, i) =>
                          /^https:\/\//i.test(url) ? (
                            <a
                              key={i}
                              className="underline"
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
              )}
            </article>
          ))}
        </>
      )}
      {data?.view === "local" &&
        data.result.list.map((row) => (
          <article
            key={row.itemId}
            className="space-y-3 rounded-xl border bg-card p-4"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant={row.state === "conflict" ? "destructive" : "secondary"}
              >
                {states[row.state]}
              </Badge>
              <h2 className="font-medium">{row.remote.title}</h2>
              <strong>{formatPrice(row.remote.priceCents / 100)}</strong>
            </div>
            <p className="text-sm text-muted-foreground">
              {row.shop} · 闲鱼 ID {row.itemId} · {statuses[row.remote.status]}
            </p>
            <Link
              className="block text-sm underline"
              href={"/xianyu/operations?productId=" + row.productId}
            >
              管理关联 · 相似商品与多店铺核对
            </Link>
            <details>
              <summary className="cursor-pointer text-sm">
                闲鱼描述及图片数量
              </summary>
              <p className="my-2 whitespace-pre-wrap break-words text-sm">
                {row.remote.description}
              </p>
              <span className="text-sm">
                共 {row.remote.images.length} 张图片
              </span>
            </details>
            {row.accountId && (
              <Link
                className="block underline"
                href={
                  row.archived
                    ? "/accounts/recycle"
                    : "/accounts/" + row.accountId + "/edit?game_key=codm"
                }
              >
                {row.archived ? "已移入回收站" : "查看账号"} {row.serialNumber}
              </Link>
            )}
            {row.state === "conflict" && (
              <p className="text-sm text-destructive">
                链接重复或两端内容不同，已保留本地数据。请核对店铺关联或前往同步中心裁决。
              </p>
            )}
            {row.state === "pending" &&
              [21, 22, 31, 36].includes(row.remote.status) && (
                <>
                  <div className="flex flex-wrap gap-2">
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
                  <p className="text-xs text-muted-foreground">
                    {mock
                      ? "本机模拟可识别“传说皮肤共32把”这类描述，字段名须与后台一致。商品文本不会发送到外部模型。"
                      : "点击“AI 补充属性”后，标题、描述和待补字段定义会发送给后台配置的模型服务。请核对建议后再建草稿。"}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() => suggest(row.itemId, row.version)}
                    >
                      AI 补充属性
                    </Button>
                    {suggestions[row.itemId] && (
                      <Button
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
                    )}
                    <Button
                      disabled={busy}
                      onClick={() => draft(row.itemId, row.version)}
                    >
                      确认为 CODM 并创建下架草稿
                    </Button>
                  </div>
                </>
              )}
          </article>
        ))}
      {data && data.view !== "publications" && !data.result.list.length && (
        <p className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">
          {view === "catalog"
            ? "暂无商品"
            : "暂无导入记录，请先在闲鱼商品详情中导入。"}
        </p>
      )}
      {data && data.view !== "publications" && (
        <div className="flex items-center justify-between text-sm">
          <span>
            共 {data.result.count} 条 · 第 {page} 页
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              disabled={busy || page <= 1}
              onClick={() => change(view, page - 1)}
            >
              上一页
            </Button>
            <Button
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
      )}
    </section>
  );
}
