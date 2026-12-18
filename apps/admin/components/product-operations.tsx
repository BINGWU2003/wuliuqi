"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { productHistory, mappingReview } from "@wuliuqi/domain";
import { Button } from "@wuliuqi/ui/components/button";
import { toast } from "@wuliuqi/ui/components/sonner";
import { requestJson } from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";
import { channelLabel } from "@/lib/channel-label";
type History = Awaited<ReturnType<typeof productHistory>>;
type Review = Awaited<ReturnType<typeof mappingReview>>;
const api = "/api/xianyu/operations";
const box = "space-y-3 rounded-xl border bg-card p-4";
const mapping = "/xianyu/operations?productId=";
function Fields({
  item,
}: {
  item: { title: string; price: number; description: string; images: string[] };
}) {
  return (
    <div className="space-y-2 break-all">
      <p className="font-medium">
        {item.title} · ¥{item.price.toFixed(2)}
      </p>
      <p className="whitespace-pre-wrap text-muted-foreground">
        {item.description || "无描述"}
      </p>
      <ol className="list-inside list-decimal text-xs text-muted-foreground">
        {item.images.map((url, i) => (
          <li key={i}>{url}</li>
        ))}
      </ol>
    </div>
  );
}
export function Operations({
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
  const { review, history, error } = state;
  useEffect(() => {
    const c = new AbortController();
    const params = productId
      ? new URLSearchParams({ productId, q: query })
      : new URLSearchParams({ accountId: accountId ?? "", page: String(page) });
    requestJson<History | Review>(api + "?" + params, { signal: c.signal })
      .then((data) => {
        if (!c.signal.aborted)
          setState("candidates" in data ? { review: data } : { history: data });
      })
      .catch((e) => {
        if (!c.signal.aborted) setState({ error: errorMessage(e, "加载失败") });
      });
    return () => c.abort();
  }, [seq, accountId, productId, page, query]);
  function refresh() {
    setState({});
    setSeq((n) => n + 1);
  }
  async function change(body: object, question: string) {
    if (!confirm(question)) return;
    setBusy(true);
    try {
      const result = await requestJson<{ message: string }>(api, {
        method: "POST",
        body: JSON.stringify({ productId, version: review?.version, ...body }),
      });
      toast.success(result.message);
      refresh();
    } catch (e) {
      toast.error(errorMessage(e, "操作失败"));
    } finally {
      setBusy(false);
    }
  }
  const align = (source: string, name: string) =>
    change(
      { action: "align", source },
      "确认以「" +
        name +
        "」的标题、描述和图片及所示售价覆盖后台和全部店铺？将沿用闲鱼当前" +
        (review?.status === 22 ? "在售" : "下架") +
        "状态。",
    );
  return (
    <main className="space-y-4 text-sm">
      <nav className="flex flex-wrap items-center gap-4">
        <Link href="/accounts" className="underline">
          账号列表
        </Link>
        <Link href="/xianyu?view=local" className="underline">
          闲鱼导入记录
        </Link>
        <Link href="/xianyu/sync" className="underline">
          同步中心
        </Link>
        <Button
          className="ml-auto"
          variant="outline"
          disabled={busy}
          onClick={refresh}
        >
          刷新
        </Button>
      </nav>
      {error ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : !history && !review ? (
        <p role="status">正在核对商品…</p>
      ) : null}
      {history && (
        <>
          <h1 className="text-xl font-semibold">
            {history.serial} · 同步与变更历史
          </h1>
          <section className={box}>
            <h2 className="font-medium">
              当前商品 ·{" "}
              {history.archived
                ? "回收站"
                : history.current.status === 3
                  ? "已售"
                  : history.current.status === 1
                    ? "已上架"
                    : "已下架"}{" "}
              · {channelLabel(history.publication ?? history.links[0]?.state)}
            </h2>
            <Fields item={history.current} />
            {history.links.map((l) => (
              <Link
                className="block underline"
                key={l.itemId}
                href={mapping + l.productId}
              >
                {l.shop} · 闲鱼 {l.itemId} · {channelLabel(l.state)} · 管理关联
              </Link>
            ))}
          </section>
          {!history.events.length && <p>还没有记录</p>}
          {history.events.map((e) => (
            <article key={e.id} className={box}>
              <div className="flex flex-wrap items-center gap-2">
                <strong>{e.action}</strong>
                <span>{channelLabel(e.result)}</span>
                <span className="text-muted-foreground">
                  {new Date(e.createdAt).toLocaleString()} ·{" "}
                  {e.source === "sync"
                    ? "闲鱼同步"
                    : e.source === "admin"
                      ? "管理后台"
                      : "开放平台"}{" "}
                  · {e.name ?? (e.actor ? "成员 " + e.actor : "系统")}{" "}
                  {e.deviceId?.slice(0, 8)}
                </span>
              </div>
              <details>
                <summary className="cursor-pointer">
                  查看记录{e.restore ? "与恢复预览" : ""}
                </summary>
                {e.restore && (
                  <div className="my-3 space-y-3 rounded-lg bg-muted p-3">
                    <strong>变更前的公开字段</strong>
                    <Fields item={e.restore} />
                    <Button
                      disabled={
                        busy || history.archived || history.current.status === 3
                      }
                      onClick={() =>
                        change(
                          {
                            action: "restore",
                            accountId: history.id,
                            eventId: e.id,
                            version: history.current.version,
                          },
                          "确认恢复以上标题、描述、售价和图片？已关联的闲鱼商品也会同步，销售状态不会从历史版本恢复。",
                        )
                      }
                    >
                      恢复这四项字段
                    </Button>
                  </div>
                )}
                <pre className="mt-2 whitespace-pre-wrap break-all text-xs">
                  {JSON.stringify(e.detail, null, 2)}
                </pre>
              </details>
            </article>
          ))}
          <div className="flex items-center justify-between">
            <Button
              disabled={busy || page === 1}
              onClick={() => {
                setState({});
                setPage(page - 1);
              }}
            >
              上一页
            </Button>
            第 {page} 页
            <Button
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
      )}
      {review && (
        <>
          <h1 className="text-xl font-semibold">
            店铺关联 · 管家商品 {review.productId}
          </h1>
          <p>
            当前有 {review.rows.length} 家店铺，闲鱼状态{" "}
            {review.status === 22 ? "在售" : "非在售（" + review.status + "）"}
            。关联按管家商品整体处理。内容不同时，可选择一个来源统一全部店铺。
          </p>
          <p className="text-muted-foreground">
            原关联的闲鱼编号 {review.previous.join("、")}
          </p>
          <div className="grid gap-3 md:grid-cols-2">
            {review.owners.map((a) => (
              <section className={box} key={a.id}>
                <Link
                  className="underline"
                  href={"/xianyu/operations?accountId=" + a.id}
                >
                  后台 · {a.serial} · 历史记录
                </Link>
                <Fields item={a} />
                {review.owners.length === 1 && (
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => align("local", "后台 " + a.serial)}
                  >
                    以后台为准
                  </Button>
                )}
              </section>
            ))}
            {review.rows.map((r) => (
              <section className={box} key={r.itemId}>
                <h2>
                  {r.shop.name} · {r.itemId} {r.shop.valid ? "" : "授权失效"}
                </h2>
                <Fields
                  item={{ ...r.remote, price: r.remote.priceCents / 100 }}
                />
                {review.owners.length === 1 && (
                  <Button
                    disabled={busy}
                    variant="outline"
                    onClick={() => align(r.shop.id, r.shop.name)}
                  >
                    以该店铺为准
                  </Button>
                )}
              </section>
            ))}
          </div>
          {review.owners.length > 0 && (
            <Button
              disabled={busy}
              variant="outline"
              onClick={() =>
                change(
                  { action: "unbind" },
                  "确认解除全部店铺关联并清除原账号的闲鱼链接？不会删除商品。",
                )
              }
            >
              解除关联
            </Button>
          )}
          <section className={box}>
            <h2 className="font-semibold">选择关联账号</h2>
            <form
              className="flex flex-wrap gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                setQuery(
                  String(new FormData(e.currentTarget).get("q") ?? "").trim(),
                );
                refresh();
              }}
            >
              <input
                name="q"
                defaultValue={query}
                maxLength={100}
                className="min-w-0 flex-1 rounded border px-3"
                placeholder="搜索后台 ID、编号或标题，留空查看相似商品"
              />
              <Button disabled={busy}>查找</Button>
            </form>
            <p className="text-muted-foreground">
              相似度仅对比标题。请核对编号、图片和售价，改绑或解绑前需先在两端下架。
            </p>
            {!review.candidates.length && <p>没有匹配账号，可输入编号搜索。</p>}
            {review.candidates.map((c) => (
              <article key={c.id} className="space-y-2 border-t pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {c.serial} · ID {c.id} · 标题相似度 {c.score}% ·{" "}
                    {c.status === 1 ? "已上架" : "已下架"}
                  </span>
                  <Button
                    size="sm"
                    disabled={busy || c.occupied}
                    onClick={() =>
                      change(
                        {
                          action: "bind",
                          accountId: c.id,
                          accountVersion: c.version,
                        },
                        "确认把管家商品 " +
                          review.productId +
                          " 的全部店铺关联至 " +
                          c.serial +
                          "？将替换原关联，差异需要核对。",
                      )
                    }
                  >
                    {c.occupied
                      ? "已有其他关联"
                      : review.owners.length
                        ? "重新关联"
                        : "确认关联"}
                  </Button>
                </div>
                <Fields item={c} />
              </article>
            ))}
          </section>
        </>
      )}
    </main>
  );
}
