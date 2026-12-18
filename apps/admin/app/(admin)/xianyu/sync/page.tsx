"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import type { syncDashboard } from "@wuliuqi/domain";
import { Button } from "@wuliuqi/ui/components/button";
import { toast } from "@wuliuqi/ui/components/sonner";
import { requestJson } from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";
type Data = Awaited<ReturnType<typeof syncDashboard>>;
const endpoint = "/api/xianyu/sync";
const labels: Record<string, string> = {
  mapping: "关联复核",
  title: "标题",
  description: "描述",
  images: "图片",
  priceCents: "售价（分）",
  status: "状态",
  push: "消息推送",
  incremental: "增量扫描",
  full: "全量核对",
  publication: "后台发布",
  resolve: "人工裁决",
  done: "完成",
  failed: "失败",
  queued: "排队中",
};
function value(row: unknown, k: string) {
  const v = (row as Record<string, unknown>)[k];
  return k === "status"
    ? v === 22
      ? "在售"
      : "下架"
    : Array.isArray(v)
      ? v.join("\n")
      : String(v ?? "—");
}
export default function Page() {
  const [data, setData] = useState<Data>();
  const [busy, setBusy] = useState(false);
  const [choices, setChoices] = useState<
    Record<string, Record<string, string>>
  >({});
  useEffect(() => {
    const c = new AbortController();
    requestJson<Data>(endpoint, { signal: c.signal })
      .then(setData)
      .catch((e) => {
        if (!c.signal.aborted) toast.error(errorMessage(e, "加载失败"));
      });
    return () => c.abort();
  }, []);
  async function run(body?: object) {
    setBusy(true);
    try {
      setData(
        await requestJson<Data>(
          endpoint,
          body ? { method: "POST", body: JSON.stringify(body) } : {},
        ),
      );
      if (body) toast.success("已处理，请核对同步记录");
    } catch (e) {
      toast.error(errorMessage(e, "同步失败"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="space-y-5 text-sm">
      <div className="flex items-center justify-between">
        <Link className="underline" href="/xianyu">
          返回闲鱼管理
        </Link>
        <Button variant="outline" disabled={busy} onClick={() => run()}>
          刷新
        </Button>
      </div>
      <h1 className="text-xl font-semibold">同步中心</h1>
      {data && (
        <>
          <section id="alerts" className="space-y-3 rounded-xl border p-4">
            <h2 className="font-semibold">
              站内告警 · {data.alerts.count} 条待确认
            </h2>
            {!data.alerts.list.length && (
              <p className="text-muted-foreground">当前没有未解决的告警</p>
            )}
            {data.alerts.list.map((a) => (
              <div
                className="flex flex-wrap items-center gap-3 border-t pt-3"
                key={a.key}
              >
                <span
                  className={
                    a.acknowledgedBy
                      ? "text-muted-foreground"
                      : "text-destructive"
                  }
                >
                  {a.message}
                </span>
                <time>{new Date(a.updatedAt).toLocaleString()}</time>
                {a.accountId && (
                  <Link
                    className="underline"
                    href={"/xianyu/operations?accountId=" + a.accountId}
                  >
                    商品历史
                  </Link>
                )}
                {a.productId && (
                  <Link
                    className="underline"
                    href={"/xianyu/operations?productId=" + a.productId}
                  >
                    管家 {a.productId} · 核对关联
                  </Link>
                )}
                {a.key.startsWith("publication/") && (
                  <Link className="underline" href="/xianyu?view=publications">
                    发布记录
                  </Link>
                )}
                {a.acknowledgedBy ? (
                  <span>成员 #{a.acknowledgedBy} 已知悉</span>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      run({ action: "ack", key: a.key, version: a.updatedAt })
                    }
                  >
                    标为已知悉
                  </Button>
                )}
              </div>
            ))}
          </section>
          {data.mock && (
            <details className="rounded-xl border p-4">
              <summary className="cursor-pointer font-semibold">
                本地模拟 · 在闲鱼 App 修改商品
              </summary>
              <form
                className="mt-3 flex flex-wrap gap-3 items-center"
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  void run({
                    action: "mock",
                    productId: f.get("id"),
                    title: f.get("title") || undefined,
                    price: f.get("price")
                      ? Math.round(Number(f.get("price")) * 100)
                      : undefined,
                    status: Number(f.get("status")) || undefined,
                    notify: f.has("notify"),
                  });
                }}
              >
                <label>
                  管家商品 ID{" "}
                  <input
                    className="rounded border p-2"
                    name="id"
                    defaultValue="10001"
                    required
                  />
                </label>
                <input
                  className="rounded border p-2"
                  aria-label="新标题"
                  name="title"
                  placeholder="新标题（选填）"
                />
                <input
                  className="rounded border p-2"
                  aria-label="新售价"
                  name="price"
                  type="number"
                  min="0.01"
                  step="0.01"
                  placeholder="售价（元，选填）"
                />
                <select
                  aria-label="模拟状态"
                  name="status"
                  className="rounded border p-2"
                >
                  <option value="">状态不变</option>
                  <option value="22">上架</option>
                  <option value="31">下架</option>
                  <option value="33">售出</option>
                </select>
                <label>
                  <input name="notify" type="checkbox" defaultChecked />{" "}
                  模拟推送
                </label>
                <Button disabled={busy}>修改模拟商品</Button>
              </form>
            </details>
          )}
          <section className="rounded-xl border p-4 space-y-4">
            <p>
              {data.options.enabled ? "同步已开启" : "同步已暂停"} · 待处理{" "}
              {data.queued} · 最近增量扫描{" "}
              {data.cursor
                ? new Date(data.cursor * 1000).toLocaleString()
                : "暂无"}{" "}
              · 全量扫描 {data.fullDay || "暂无"}
            </p>
            <form
              key={JSON.stringify(data.options)}
              className="flex flex-wrap gap-4 items-center"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void run({
                  action: "settings",
                  options: {
                    enabled: f.has("enabled"),
                    push: f.has("push"),
                    incremental: f.has("incremental"),
                    full: f.has("full"),
                    ai: f.has("ai"),
                    minutes: Number(f.get("minutes")),
                    retries: Number(f.get("retries")),
                  },
                });
              }}
            >
              {(["enabled", "push", "incremental", "full", "ai"] as const).map(
                (k) => (
                  <label key={k}>
                    <input
                      type="checkbox"
                      name={k}
                      defaultChecked={data.options[k]}
                    />{" "}
                    {k === "enabled"
                      ? "同步总开关"
                      : k === "ai"
                        ? "AI 属性建议"
                        : labels[k]}
                  </label>
                ),
              )}
              <label>
                增量间隔（分钟）{" "}
                <input
                  className="rounded border p-1 w-20"
                  name="minutes"
                  type="number"
                  required
                  min={1}
                  max={1440}
                  defaultValue={data.options.minutes}
                />
              </label>
              <label>
                最多重试{" "}
                <input
                  className="rounded border p-1 w-16"
                  name="retries"
                  type="number"
                  required
                  min={0}
                  max={5}
                  defaultValue={data.options.retries}
                />
              </label>
              <Button disabled={busy}>保存设置</Button>
            </form>
            <div className="flex gap-2">
              {["incremental", "full"].map((manual) => (
                <Button
                  variant="outline"
                  key={manual}
                  disabled={busy || !data.options.enabled}
                  onClick={() => run({ action: "scan", manual })}
                >
                  立即{labels[manual]}
                </Button>
              ))}
            </div>
            <p className="text-muted-foreground">
              暂停后推送仍会入库。扫描按批执行，剩余任务由定时调度继续处理。失败的扫描需先重试。
            </p>
          </section>
          <h2 className="font-semibold">
            待裁决冲突 · {data.conflicts.length}
          </h2>
          {data.conflicts.map((c) => (
            <section
              key={c.version}
              className="space-y-3 rounded-xl border p-4"
            >
              <strong>管家商品 {c.productId}</strong>
              {c.fields.map((k) => (
                <fieldset key={k} className="space-y-2">
                  <legend>{labels[k]}</legend>
                  <p className="break-all text-muted-foreground">
                    上次同步 {value(c.baseline, k)}
                  </p>
                  <div className="grid gap-2 md:grid-cols-2">
                    {(["local", "remote"] as const).map((side) => (
                      <label
                        key={side}
                        className="p-3 border rounded-lg break-all whitespace-pre-wrap has-checked:border-primary"
                      >
                        <input
                          type="radio"
                          name={c.version + k}
                          onChange={() =>
                            setChoices((v) => ({
                              ...v,
                              [c.version]: { ...v[c.version], [k]: side },
                            }))
                          }
                        />{" "}
                        {side === "local" ? "后台" : "闲鱼"} ·{" "}
                        {value(c[side], k)}
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
              <Button
                disabled={
                  busy ||
                  !data.options.enabled ||
                  c.fields.some((k) => !choices[c.version]?.[k])
                }
                onClick={() =>
                  run({
                    action: "resolve",
                    resolution: {
                      productId: c.productId,
                      version: c.version,
                      choices: choices[c.version],
                    },
                  })
                }
              >
                按所选值同步
              </Button>
            </section>
          ))}
          {(["errors", "history"] as const).map((tab) => (
            <section key={tab} className="rounded-xl border p-4">
              <h2 className="mb-3 font-semibold">
                {tab === "errors" ? "待重试异常" : "最近同步记录"}
              </h2>
              {!data[tab].length && <p>暂无记录</p>}
              {data[tab].map((t) => (
                <div
                  key={t.id}
                  className="flex flex-wrap gap-3 border-t py-3 items-center"
                >
                  <span>{new Date(t.updatedAt).toLocaleString()}</span>
                  <span>
                    {labels[t.source]} · {t.productId || "列表"}
                  </span>
                  <span>
                    {labels[t.state]}{" "}
                    {t.attempts ? "· 失败 " + t.attempts + " 次" : ""}
                  </span>
                  <span>{t.message}</span>
                  {t.state === "failed" && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => run({ action: "retry", id: t.id })}
                    >
                      重新入队
                    </Button>
                  )}
                </div>
              ))}
            </section>
          ))}
        </>
      )}
    </main>
  );
}
