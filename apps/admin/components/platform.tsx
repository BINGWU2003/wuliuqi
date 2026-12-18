"use client";
import { useEffect, useState } from "react";
import type { platformOverview } from "@wuliuqi/domain";
import type { Authorization, ProductChange } from "@wuliuqi/validators";
import { Button } from "@wuliuqi/ui/components/button";
import { toast } from "@wuliuqi/ui/components/sonner";
import { requestJson } from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";

type Data = Awaited<ReturnType<typeof platformOverview>>;
const url = "/api/platform";
const tabs = [
  "网页确认",
  "授权设备",
  "操作审计",
  "成员管理",
  "接入指南",
] as const;
const panel = "rounded-xl border bg-card p-5 space-y-4";
const field = "rounded-md border px-3 py-2 min-w-0";
const time = (v: Date) => new Date(v).toLocaleString();
const labels: Record<string, string> = {
  price: "售价（元）",
  title: "标题",
  images: "图片",
  description: "描述",
  attributes: "属性",
  status: "状态",
};
function show(k: string, v: unknown) {
  if (k === "status") return v === 1 ? "上架" : v === 2 ? "下架" : "已售";
  return typeof v === "object" ? JSON.stringify(v) : String(v ?? "—");
}
function Preview({ value }: { value: unknown }) {
  const changes = value as (ProductChange & {
    before: Record<string, unknown>;
  })[];
  return (
    <div className="max-h-96 overflow-auto divide-y">
      {changes.map((c) => (
        <div className="py-3 space-y-2 break-all" key={c.id}>
          <strong>
            #{c.id} · {String(c.before.title)}
          </strong>
          {c.action === "delete" ? (
            <p className="text-destructive">
              移入回收站并下架 · 当前售价 ¥{String(c.before.price)}
            </p>
          ) : (
            Object.entries(c.patch).map(([k, v]) => (
              <div
                key={k}
                className="grid grid-cols-[6rem_1fr_1fr] gap-3 whitespace-pre-wrap"
              >
                <span>{labels[k]}</span>
                <span className="text-muted-foreground">
                  原值 {show(k, c.before[k])}
                </span>
                <span>改为 {show(k, v)}</span>
              </div>
            ))
          )}
        </div>
      ))}
    </div>
  );
}
export function Platform({
  request,
  device,
  approval,
}: {
  request?: Authorization;
  device: boolean;
  approval?: string;
}) {
  const [data, setData] = useState<Data>();
  const [tab, setTab] = useState<(typeof tabs)[number]>(
    device ? "授权设备" : "网页确认",
  );
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [privateRead, setPrivate] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const c = new AbortController();
    requestJson<Data>(url, { signal: c.signal })
      .then(setData)
      .catch((e) => {
        if (!c.signal.aborted) setError(errorMessage(e, "加载失败"));
      });
    return () => c.abort();
  }, []);
  async function run(body?: object) {
    setBusy(true);
    setError("");
    try {
      if (body) {
        const result = await requestJson<{ redirect?: string; name?: string }>(
          url,
          { method: "POST", body: JSON.stringify(body) },
        );
        if (result.redirect) {
          location.replace(result.redirect);
          return;
        }
        if (result.name) {
          setName(result.name);
          return;
        }
        setName("");
        setCode("");
        setPrivate(false);
        toast.success("操作已完成");
      }
      setData(await requestJson<Data>(url));
    } catch (e) {
      setError(errorMessage(e, "操作失败"));
    } finally {
      setBusy(false);
    }
  }
  const consent =
    request || name ? (
      <section className={panel}>
        <h2 className="font-semibold text-lg">授权五六七 CLI</h2>
        <p>
          设备名称{" "}
          <strong className="break-all">{request?.device_name ?? name}</strong>
        </p>
        {request ? (
          <p>仅在本机主动登录时允许。回调地址 {request.redirect_uri}</p>
        ) : (
          <p>确认终端显示的设备码为 {code}。请勿为他人提供的设备码授权。</p>
        )}
        <p>
          允许设备读取和编辑商品、发布、上下架、上传图片和触发同步。改价、批量操作和删除仍需你在网页确认。设备授权有效期为
          30 天。
        </p>
        <label className="block">
          <input
            type="checkbox"
            checked={privateRead}
            onChange={(e) => setPrivate(e.target.checked)}
          />{" "}
          额外允许读取成本价和绑定邮箱
        </label>
        <div className="flex gap-3">
          {[true, false].map((allow) => (
            <Button
              key={String(allow)}
              disabled={busy}
              variant={allow ? "default" : "outline"}
              onClick={() =>
                run(
                  request
                    ? { action: "authorize", request, allow, privateRead }
                    : { action: "device", code, allow, privateRead },
                )
              }
            >
              {allow ? "允许登录" : "拒绝"}
            </Button>
          ))}
        </div>
      </section>
    ) : null;
  const pending =
    data?.approvals.filter((a) => !approval || a.id === approval) ?? [];
  return (
    <main className="space-y-5 text-sm">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">开放平台</h1>
        <Button variant="outline" disabled={busy} onClick={() => run()}>
          刷新
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {data && (
        <>
          <p className="text-muted-foreground">
            当前管理员 · {data.members.find((m) => m.id === data.actor)?.email}
          </p>
          {consent}
          {!request && (
            <>
              <nav className="flex flex-wrap gap-2">
                {tabs.map((t) => (
                  <Button
                    size="sm"
                    key={t}
                    variant={tab === t ? "default" : "outline"}
                    onClick={() => setTab(t)}
                  >
                    {t}
                    {t === "网页确认" ? " · " + data.approvals.length : ""}
                  </Button>
                ))}
              </nav>
              {tab === "网页确认" && (
                <>
                  {approval && (
                    <a className="block underline" href="/platform">
                      查看全部确认请求
                    </a>
                  )}
                  {!pending.length && (
                    <p className={panel}>
                      {approval
                        ? "请求已处理、已过期或不属于当前账号。"
                        : "暂无待确认操作"}
                    </p>
                  )}
                  {pending.map((a) => (
                    <section className={panel} key={a.id}>
                      <p>
                        设备 {a.device.name} · 截止 {time(a.expiresAt)}
                      </p>
                      <Preview value={a.changes} />
                      <div className="flex gap-2">
                        <Button
                          disabled={busy}
                          onClick={() =>
                            run({ action: "decide", id: a.id, allow: true })
                          }
                        >
                          确认并执行以上操作
                        </Button>
                        <Button
                          disabled={busy}
                          variant="outline"
                          onClick={() =>
                            run({ action: "decide", id: a.id, allow: false })
                          }
                        >
                          拒绝
                        </Button>
                      </div>
                    </section>
                  ))}
                </>
              )}
              {tab === "授权设备" && (
                <>
                  {!name && (
                    <form
                      className={panel}
                      onSubmit={(e) => {
                        e.preventDefault();
                        void run({ action: "lookup", code });
                      }}
                    >
                      <h2 className="font-semibold">远程设备登录</h2>
                      <div className="flex flex-wrap gap-3">
                        <input
                          aria-label="设备码"
                          className={field}
                          placeholder="XXXX-XXXX-XXXX"
                          value={code}
                          maxLength={20}
                          required
                          onChange={(e) => setCode(e.target.value)}
                          disabled={busy}
                        />
                        <Button disabled={busy}>核对设备码</Button>
                      </div>
                    </form>
                  )}
                  <section className={panel}>
                    <h2 className="font-semibold">
                      我的设备 · {data.authorized.length}
                    </h2>
                    {data.authorized.map((d) => (
                      <div
                        key={d.id}
                        className="flex items-center justify-between gap-3 border-t pt-3"
                      >
                        <div className="break-all">
                          {d.name} ·{" "}
                          {d.privateRead ? "含成本和邮箱" : "常规商品访问"}
                          <div className="text-muted-foreground">
                            {d.id.slice(0, 8)} · {time(d.expiresAt)} 到期
                          </div>
                        </div>
                        <Button
                          variant="outline"
                          disabled={busy}
                          onClick={() => {
                            if (
                              confirm(
                                "撤销后此设备需要重新登录，待确认请求将失效。",
                              )
                            )
                              void run({ action: "revoke", id: d.id });
                          }}
                        >
                          撤销
                        </Button>
                      </div>
                    ))}
                  </section>
                </>
              )}
              {tab === "操作审计" && (
                <section className={panel}>
                  <h2 className="font-semibold">最近 100 条记录</h2>
                  {data.logs.map((l) => (
                    <div key={l.id} className="border-t pt-3 space-y-1">
                      <p>
                        {l.action} · {l.result}{" "}
                        {l.productId ? "· 商品 #" + l.productId : ""}
                      </p>
                      <p className="text-muted-foreground">
                        {time(l.createdAt)} ·{" "}
                        {data.members.find((m) => m.id === l.actor)?.name ??
                          (l.actor ? "#" + l.actor : "系统")}{" "}
                        ·{" "}
                        {l.deviceId?.slice(0, 8) ??
                          (l.source === "sync"
                            ? "闲鱼同步"
                            : l.source === "admin"
                              ? "管理网页"
                              : "开放平台")}
                      </p>
                      {l.detail !== null && (
                        <details>
                          <summary>查看操作详情</summary>
                          <pre className="whitespace-pre-wrap break-all">
                            {JSON.stringify(l.detail, null, 2)}
                          </pre>
                        </details>
                      )}
                    </div>
                  ))}
                </section>
              )}
              {tab === "成员管理" && (
                <section className={panel}>
                  <h2 className="font-semibold">全部成员均为超级管理员</h2>
                  <form
                    className="flex flex-wrap gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const form = e.currentTarget;
                      const values = Object.fromEntries(new FormData(form));
                      if (
                        confirm(
                          "要为 " + values.email + " 创建超级管理员账号吗？",
                        )
                      ) {
                        void run({ action: "add", ...values });
                        form.reset();
                      }
                    }}
                  >
                    <input
                      className={field}
                      name="name"
                      placeholder="姓名"
                      required
                    />
                    <input
                      className={field}
                      type="email"
                      name="email"
                      placeholder="邮箱"
                      required
                    />
                    <input
                      className={field}
                      name="password"
                      type="password"
                      autoComplete="new-password"
                      placeholder="密码（至少 12 位）"
                      minLength={12}
                      required
                    />
                    <Button disabled={busy}>新增成员</Button>
                  </form>
                  {data.members.map((m) => (
                    <div
                      className="flex items-center justify-between border-t pt-3"
                      key={m.id}
                    >
                      <span>
                        {m.name} · {m.email}
                      </span>
                      {m.id !== data.actor && (
                        <Button
                          disabled={busy}
                          variant="outline"
                          onClick={() => {
                            if (
                              confirm(
                                "确认移除 " +
                                  m.email +
                                  "？该成员的登录与设备授权将失效。",
                              )
                            )
                              void run({ action: "remove", id: m.id });
                          }}
                        >
                          移除
                        </Button>
                      )}
                    </div>
                  ))}
                </section>
              )}
              {tab === "接入指南" && (
                <section className={panel}>
                  <h2 className="font-semibold">CLI 与 API</h2>
                  <p>
                    安装五六七 CLI
                    后，在终端执行下方命令。请在浏览器核对设备名与当前管理员账号。
                  </p>
                  <pre className="overflow-auto rounded-md bg-muted p-3">
                    wlq auth login --server{" "}
                    {typeof window === "undefined"
                      ? ""
                      : window.location.origin}
                  </pre>
                  <p>
                    远程终端加上 <code>--device</code>
                    ，在「授权设备」页输入终端显示的设备码。登录后可用{" "}
                    <code>wlq product list --json</code> 查询商品。
                  </p>
                  <p>
                    商品修改需携带最新版本。收到 HTTP 202
                    时，打开返回的确认链接，核对改动并确认。设备丢失时请立即撤销。
                  </p>
                  <a className="underline" href="/api/v1/openapi.json">
                    查看 OpenAPI 3.1
                  </a>
                </section>
              )}
            </>
          )}
        </>
      )}
    </main>
  );
}
