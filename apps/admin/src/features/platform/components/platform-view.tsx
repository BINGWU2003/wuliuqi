"use client";

import type { platformOverview } from "@wuliuqi/domain";
import type { Authorization, ProductChange } from "@wuliuqi/validators";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Icons } from "@/components/icons";
import PageContainer from "@/components/layout/page-container";
import { AlertModal } from "@/components/modal/alert-modal";
import { SyncResultBadge } from "@/components/status-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { PermissionPicker } from "./permission-picker";
import { defaultPermissions, type Permission } from "@wuliuqi/validators";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { requestJson } from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";
import {
  ValidatedForm,
  type FormErrorHandle,
} from "@/components/forms/validation";
import { useAppForm } from "@/lib/form";
import { EMPTY_VALUE, isEmptyDisplayValue } from "@/lib/format";
import { cn } from "@/lib/utils";

type Data = Awaited<ReturnType<typeof platformOverview>>;
const url = "/api/platform";
const formatTime = (v: Date) => new Date(v).toLocaleString();

const fieldLabels: Record<string, string> = {
  price: "售价（元）",
  title: "标题",
  images: "图片",
  description: "描述",
  attributes: "属性",
  status: "状态",
};

const deviceLookupSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, "请输入设备码")
    .max(20, "设备码长度不能超过 20 位"),
});

const addMemberSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "请输入姓名")
    .max(100, "姓名不能超过 100 个字符"),
  email: z.email("请输入有效的邮箱地址").max(100, "邮箱不能超过 100 个字符"),
  password: z
    .string()
    .min(12, "密码长度至少 12 位")
    .refine(
      (v) => new TextEncoder().encode(v).length <= 72,
      "密码不能超过 72 字节",
    ),
});

function showChangeValue(k: string, v: unknown, prefix = "") {
  if (isEmptyDisplayValue(v)) return EMPTY_VALUE;
  if (k === "status") return v === 1 ? "上架" : v === 2 ? "下架" : "已售";
  if (typeof v === "object") return JSON.stringify(v);
  if (typeof v === "string" || typeof v === "number" || typeof v === "boolean")
    return prefix + String(v);
  return EMPTY_VALUE;
}

function ChangePreview({ value }: { value: unknown }) {
  const changes = value as (ProductChange & {
    before: Record<string, unknown>;
  })[];
  return (
    <div className="divide-border max-h-96 divide-y overflow-auto rounded-lg border p-3">
      {changes.map((c) => (
        <div
          className="space-y-2 py-3 text-xs break-all first:pt-0 last:pb-0"
          key={c.id}
        >
          <div className="text-sm font-semibold">
            #{c.id} · {showChangeValue("title", c.before.title)}
          </div>
          {c.action === "delete" ? (
            <p className="text-destructive">
              删除账号 · 当前售价{" "}
              {showChangeValue("price", c.before.price, "¥")}
            </p>
          ) : (
            Object.entries(c.patch).map(([k, v]) => (
              <div
                key={k}
                className="grid grid-cols-[5.5rem_1fr_1fr] gap-3 whitespace-pre-wrap"
              >
                <span className="font-medium">{fieldLabels[k] ?? k}</span>
                <span className="text-muted-foreground">
                  原值：{showChangeValue(k, c.before[k])}
                </span>
                <span>改为：{showChangeValue(k, v)}</span>
              </div>
            ))
          )}
        </div>
      ))}
    </div>
  );
}

export function PlatformView({
  request,
  device,
  approval,
}: {
  request?: Authorization;
  device: boolean;
  approval?: string;
}) {
  const [data, setData] = useState<Data>();
  const [tab, setTab] = useState<string>(device ? "devices" : "approvals");
  const [busy, setBusy] = useState(false);
  const [verifiedCode, setVerifiedCode] = useState("");
  const [name, setName] = useState("");
  const [permissions, setPermissions] =
    useState<Permission[]>(defaultPermissions);
  const [editing, setEditing] = useState<{
    id: string;
    permissions: Permission[];
  }>();
  const [error, setError] = useState("");
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    body: object;
    destructive?: boolean;
    onSuccessResetMember?: boolean;
  } | null>(null);

  useEffect(() => {
    const c = new AbortController();
    requestJson<Data>(url, { signal: c.signal })
      .then(setData)
      .catch((e) => {
        if (!c.signal.aborted) setError(errorMessage(e, "加载失败"));
      });
    return () => c.abort();
  }, []);

  async function run(body?: object, onDone?: () => void) {
    setBusy(true);
    setError("");
    try {
      if (body) {
        const result = await requestJson<{ redirect?: string; name?: string }>(
          url,
          {
            method: "POST",
            body: JSON.stringify(body),
          },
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
        setVerifiedCode("");
        setPermissions(defaultPermissions);
        onDone?.();
        toast.success("操作已完成");
      }
      setData(await requestJson<Data>(url));
    } catch (e) {
      if (body && "action" in body && body.action === "lookup") throw e;
      if (
        body &&
        "action" in body &&
        body.action === "add" &&
        memberErrors.current
      )
        memberErrors.current.report(e);
      else setError(errorMessage(e, "操作失败"));
    } finally {
      setBusy(false);
    }
  }

  const memberErrors = useRef<FormErrorHandle>(null);
  const deviceForm = useAppForm({
    defaultValues: { code: "" },
    validators: { onChange: deviceLookupSchema },
    onSubmit: async ({ value }) => {
      const trimmed = value.code.trim();
      setVerifiedCode(trimmed);
      await run({ action: "lookup", code: trimmed });
    },
  });

  const memberForm = useAppForm({
    defaultValues: { name: "", email: "", password: "" },
    validators: { onChange: addMemberSchema },
    onSubmit: ({ value }) => {
      setConfirmState({
        title: "创建超级管理员",
        description: `确认要为 ${value.email} 创建超级管理员账号吗？`,
        body: {
          action: "add",
          name: value.name.trim(),
          email: value.email.trim(),
          password: value.password,
        },
        onSuccessResetMember: true,
      });
    },
  });

  const pendingApprovals =
    data?.approvals.filter((a) => !approval || a.id === approval) ?? [];
  const currentAdmin = data?.members.find((m) => m.id === data.actor);

  const consentCard =
    request || name ? (
      <Card className="border-primary/40 shadow-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Icons.shield className="text-primary size-5" />
            授权五六七 CLI
          </CardTitle>
          <CardDescription>
            设备名称：
            <strong className="text-foreground break-all">
              {request?.device_name ?? name}
            </strong>
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <p className="text-muted-foreground">
            {request
              ? `仅在本机主动登录时允许。回调地址：${request.redirect_uri}`
              : `确认终端显示的设备码为 ${verifiedCode}。请勿为他人提供的设备码授权。`}
          </p>
          <p>授权有效期 30 天。改价、批量操作和删除仍需网页确认。</p>
          <PermissionPicker
            value={permissions}
            onChange={setPermissions}
            disabled={busy}
          />
          <div className="flex gap-3">
            <Button
              disabled={busy}
              onClick={() =>
                void run(
                  request
                    ? { action: "authorize", request, allow: true, permissions }
                    : {
                        action: "device",
                        code: verifiedCode,
                        allow: true,
                        permissions,
                      },
                  () => deviceForm.reset(),
                )
              }
            >
              允许登录
            </Button>
            <Button
              disabled={busy}
              variant="outline"
              onClick={() =>
                void run(
                  request
                    ? {
                        action: "authorize",
                        request,
                        allow: false,
                        permissions,
                      }
                    : {
                        action: "device",
                        code: verifiedCode,
                        allow: false,
                        permissions,
                      },
                  () => deviceForm.reset(),
                )
              }
            >
              拒绝
            </Button>
          </div>
        </CardContent>
      </Card>
    ) : null;

  return (
    <PageContainer
      pageTitle="开放平台"
      pageDescription={
        currentAdmin
          ? `当前管理员：${currentAdmin.email} · 管理 CLI 授权设备、网页确认与操作审计。`
          : "管理五六七 CLI 设备授权、高危操作审批、审计日志与管理员成员。"
      }
      pageHeaderAction={
        <Button variant="outline" disabled={busy} onClick={() => void run()}>
          <Icons.refresh className={cn("size-4", busy && "animate-spin")} />
          刷新
        </Button>
      }
    >
      <div className="space-y-5 text-sm">
        {error ? (
          <Alert variant="destructive">
            <Icons.alertCircle className="size-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        {!data && !error ? (
          <PlatformSkeleton />
        ) : data ? (
          <div
            aria-busy={busy || undefined}
            className={cn(
              "space-y-5 transition-opacity",
              busy && "opacity-60 delay-150",
            )}
          >
            {consentCard}
            {!request ? (
              <div className="space-y-4">
                <Select
                  items={[
                    {
                      value: "approvals",
                      label: `网页确认 (${data.approvals.length})`,
                    },
                    { value: "devices", label: "授权设备" },
                    { value: "audit", label: "操作审计" },
                    { value: "members", label: "成员管理" },
                    { value: "guide", label: "接入指南" },
                  ]}
                  value={tab}
                  onValueChange={(val) => setTab(val ?? "approvals")}
                >
                  <SelectTrigger className="w-44">
                    <SelectValue placeholder="切换模块" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="approvals">
                      网页确认 ({data.approvals.length})
                    </SelectItem>
                    <SelectItem value="devices">授权设备</SelectItem>
                    <SelectItem value="audit">操作审计</SelectItem>
                    <SelectItem value="members">成员管理</SelectItem>
                    <SelectItem value="guide">接入指南</SelectItem>
                  </SelectContent>
                </Select>

                {tab === "approvals" ? (
                  <div className="space-y-4">
                    {approval ? (
                      <Link
                        className="text-primary inline-block text-sm underline underline-offset-4"
                        href="/dashboard/platform"
                      >
                        查看全部确认请求
                      </Link>
                    ) : null}
                    {pendingApprovals.length === 0 ? (
                      <Empty className="border">
                        <EmptyHeader>
                          <EmptyMedia variant="icon">
                            <Icons.checks />
                          </EmptyMedia>
                          <EmptyTitle>
                            {approval ? "确认请求不可用" : "暂无待确认操作"}
                          </EmptyTitle>
                          <EmptyDescription>
                            {approval
                              ? "该请求已处理、已过期或不属于当前管理员账号。"
                              : "所有 CLI 敏感操作请求均已处理完成。"}
                          </EmptyDescription>
                        </EmptyHeader>
                      </Empty>
                    ) : (
                      pendingApprovals.map((a) => (
                        <Card key={a.id} className="shadow-none">
                          <CardHeader>
                            <CardTitle className="text-base">
                              设备：{a.device.name}
                            </CardTitle>
                            <CardDescription>
                              截止时间：{formatTime(a.expiresAt)}
                            </CardDescription>
                          </CardHeader>
                          <CardContent className="space-y-4">
                            <ChangePreview value={a.changes} />
                            <div className="flex gap-2">
                              <Button
                                disabled={busy}
                                onClick={() =>
                                  void run({
                                    action: "decide",
                                    id: a.id,
                                    allow: true,
                                  })
                                }
                              >
                                确认并执行以上操作
                              </Button>
                              <Button
                                disabled={busy}
                                variant="outline"
                                onClick={() =>
                                  void run({
                                    action: "decide",
                                    id: a.id,
                                    allow: false,
                                  })
                                }
                              >
                                拒绝
                              </Button>
                            </div>
                          </CardContent>
                        </Card>
                      ))
                    )}
                  </div>
                ) : null}

                {tab === "devices" ? (
                  <div className="space-y-4">
                    {!name ? (
                      <Card className="shadow-none">
                        <CardHeader>
                          <CardTitle className="text-base">
                            远程设备登录
                          </CardTitle>
                          <CardDescription>
                            输入终端显示的设备码以核对并授权。
                          </CardDescription>
                        </CardHeader>
                        <CardContent>
                          <ValidatedForm
                            form={deviceForm}
                            className="flex flex-wrap items-start gap-3"
                          >
                            <div className="w-64">
                              <deviceForm.AppField name="code">
                                {(field) => (
                                  <field.TextField
                                    label="设备码"
                                    required
                                    className="font-mono"
                                    placeholder="XXXX-XXXX-XXXX"
                                    maxLength={20}
                                    disabled={busy}
                                  />
                                )}
                              </deviceForm.AppField>
                            </div>
                            <div className="pt-6">
                              <deviceForm.AppForm>
                                <deviceForm.SubmitButton disabled={busy}>
                                  核对设备码
                                </deviceForm.SubmitButton>
                              </deviceForm.AppForm>
                            </div>
                          </ValidatedForm>
                        </CardContent>
                      </Card>
                    ) : null}

                    <Card className="shadow-none">
                      <CardHeader>
                        <CardTitle className="text-base">
                          我的授权设备 · {data.authorized.length}
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="divide-border divide-y">
                        {data.authorized.length === 0 ? (
                          <Empty className="border-0 py-8">
                            <EmptyHeader>
                              <EmptyMedia variant="icon">
                                <Icons.device />
                              </EmptyMedia>
                              <EmptyTitle>暂无已授权设备</EmptyTitle>
                              <EmptyDescription>
                                在终端运行五六七 CLI
                                登录或输入上方设备码即可完成授权。
                              </EmptyDescription>
                            </EmptyHeader>
                          </Empty>
                        ) : (
                          data.authorized.map((d) => (
                            <div
                              key={d.id}
                              className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                            >
                              <div className="min-w-0 space-y-0.5 break-all">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-medium">{d.name}</span>
                                  <Badge variant="secondary">
                                    {d.permissions.length} 项权限
                                  </Badge>
                                </div>
                                <div className="text-muted-foreground font-mono text-xs">
                                  {d.id.slice(0, 8)} · {formatTime(d.expiresAt)}{" "}
                                  到期
                                </div>
                              </div>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={busy}
                                onClick={() =>
                                  setEditing({
                                    id: d.id,
                                    permissions: d.permissions,
                                  })
                                }
                              >
                                编辑权限
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={busy}
                                onClick={() =>
                                  setConfirmState({
                                    title: "撤销设备授权",
                                    description: `撤销「${d.name}」后，此设备需要重新登录，所有待确认请求将立即失效。`,
                                    body: { action: "revoke", id: d.id },
                                    destructive: true,
                                  })
                                }
                              >
                                撤销
                              </Button>
                              {editing?.id === d.id && (
                                <div className="w-full space-y-3">
                                  <PermissionPicker
                                    value={editing.permissions}
                                    onChange={(permissions) =>
                                      setEditing({ ...editing, permissions })
                                    }
                                    disabled={busy}
                                  />
                                  <p className="text-xs text-muted-foreground">
                                    保存后立即生效，此设备待审批的操作将失效。
                                  </p>
                                  <Button
                                    size="sm"
                                    disabled={busy}
                                    onClick={() =>
                                      void run(
                                        { action: "permissions", ...editing },
                                        () => setEditing(undefined),
                                      )
                                    }
                                  >
                                    保存权限
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    disabled={busy}
                                    onClick={() => setEditing(undefined)}
                                  >
                                    取消
                                  </Button>
                                </div>
                              )}
                            </div>
                          ))
                        )}
                      </CardContent>
                    </Card>
                  </div>
                ) : null}

                {tab === "audit" ? (
                  <div>
                    <Card className="shadow-none">
                      <CardHeader>
                        <CardTitle className="text-base">
                          操作审计 · 最近 100 条
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="divide-border divide-y">
                        {data.logs.length === 0 ? (
                          <Empty className="border-0 py-8">
                            <EmptyHeader>
                              <EmptyMedia variant="icon">
                                <Icons.history />
                              </EmptyMedia>
                              <EmptyTitle>暂无操作审计记录</EmptyTitle>
                              <EmptyDescription>
                                通过开放平台或 CLI 产生的操作将记录在此处。
                              </EmptyDescription>
                            </EmptyHeader>
                          </Empty>
                        ) : (
                          data.logs.map((l) => (
                            <div
                              key={l.id}
                              className="space-y-1 py-3 first:pt-0 last:pb-0"
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-medium">{l.action}</span>
                                <SyncResultBadge
                                  result={l.result}
                                  label={l.result}
                                />
                                {l.productId ? (
                                  <span className="text-muted-foreground font-mono text-xs">
                                    商品 #{l.productId}
                                  </span>
                                ) : null}
                              </div>
                              <p className="text-muted-foreground text-xs">
                                {formatTime(l.createdAt)} ·{" "}
                                {data.members.find((m) => m.id === l.actor)
                                  ?.name ??
                                  (l.actor ? `#${l.actor}` : "系统")}{" "}
                                ·{" "}
                                {l.deviceId?.slice(0, 8) ??
                                  (l.source === "sync"
                                    ? "闲鱼同步"
                                    : l.source === "admin"
                                      ? "管理网页"
                                      : "开放平台")}
                              </p>
                              {l.detail !== null ? (
                                <details className="text-xs">
                                  <summary className="text-muted-foreground cursor-pointer">
                                    查看操作详情
                                  </summary>
                                  <pre className="bg-muted mt-1.5 overflow-auto rounded-md p-2 whitespace-pre-wrap break-all">
                                    {JSON.stringify(l.detail, null, 2)}
                                  </pre>
                                </details>
                              ) : null}
                            </div>
                          ))
                        )}
                      </CardContent>
                    </Card>
                  </div>
                ) : null}

                {tab === "members" ? (
                  <div className="space-y-4">
                    <Card className="shadow-none">
                      <CardHeader>
                        <CardTitle className="text-base">
                          新增管理员成员
                        </CardTitle>
                        <CardDescription>
                          全部成员均具备超级管理员权限。
                        </CardDescription>
                      </CardHeader>
                      <CardContent>
                        <ValidatedForm
                          form={memberForm}
                          errorsRef={memberErrors}
                          className="grid items-start gap-3 sm:grid-cols-[1fr_1fr_1fr_auto]"
                        >
                          <memberForm.AppField name="name">
                            {(field) => (
                              <field.TextField
                                label="姓名"
                                required
                                placeholder="姓名"
                              />
                            )}
                          </memberForm.AppField>
                          <memberForm.AppField name="email">
                            {(field) => (
                              <field.TextField
                                label="邮箱"
                                required
                                type="email"
                                placeholder="邮箱"
                              />
                            )}
                          </memberForm.AppField>
                          <memberForm.AppField name="password">
                            {(field) => (
                              <field.TextField
                                label="密码"
                                required
                                type="password"
                                autoComplete="new-password"
                                placeholder="至少 12 位"
                              />
                            )}
                          </memberForm.AppField>
                          <div className="sm:pt-6">
                            <memberForm.AppForm>
                              <memberForm.SubmitButton
                                disabled={busy}
                                className="w-full sm:w-auto"
                              >
                                新增成员
                              </memberForm.SubmitButton>
                            </memberForm.AppForm>
                          </div>
                        </ValidatedForm>
                      </CardContent>
                    </Card>

                    <Card className="shadow-none">
                      <CardHeader>
                        <CardTitle className="text-base">
                          成员列表 · {data.members.length}
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="divide-border divide-y">
                        {data.members.map((m) => (
                          <div
                            className="flex items-center justify-between py-3 first:pt-0 last:pb-0"
                            key={m.id}
                          >
                            <div>
                              <span className="font-medium">{m.name}</span>
                              <span className="text-muted-foreground ml-2 text-xs">
                                {m.email}
                              </span>
                              {m.id === data.actor ? (
                                <Badge variant="secondary" className="ml-2">
                                  当前账号
                                </Badge>
                              ) : null}
                            </div>
                            {m.id !== data.actor ? (
                              <Button
                                size="sm"
                                disabled={busy}
                                variant="outline"
                                onClick={() =>
                                  setConfirmState({
                                    title: "移除管理员成员",
                                    description: `确认移除 ${m.email}？该成员的登录会话与设备授权将立即失效。`,
                                    body: { action: "remove", id: m.id },
                                    destructive: true,
                                  })
                                }
                              >
                                移除
                              </Button>
                            ) : null}
                          </div>
                        ))}
                      </CardContent>
                    </Card>
                  </div>
                ) : null}

                {tab === "guide" ? (
                  <div>
                    <Card className="shadow-none">
                      <CardHeader>
                        <CardTitle className="text-base">
                          CLI 与 OpenAPI 接入指南
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <p>
                          安装五六七 CLI
                          后，在终端执行下方命令。请在浏览器核对设备名与当前管理员账号。
                        </p>
                        <pre className="bg-muted overflow-auto rounded-lg p-3 font-mono text-xs">
                          wlq login --server{" "}
                          {typeof window === "undefined"
                            ? ""
                            : window.location.origin}
                        </pre>
                        <p className="text-muted-foreground">
                          远程终端加上{" "}
                          <code className="bg-muted rounded px-1 py-0.5">
                            --device
                          </code>
                          ，在「授权设备」页输入终端显示的设备码。登录后可用{" "}
                          <code className="bg-muted rounded px-1 py-0.5">
                            wlq product list --json
                          </code>{" "}
                          查询商品。
                        </p>
                        <p className="text-muted-foreground">
                          商品修改需携带最新版本。收到 HTTP 202
                          时，打开返回的确认链接，核对改动并确认。设备丢失时请立即撤销。
                        </p>
                        <a
                          className="text-primary inline-flex items-center gap-1 underline underline-offset-4"
                          href="/api/v1/openapi.json"
                          target="_blank"
                          rel="noreferrer"
                        >
                          查看 OpenAPI 3.1 规范
                          <Icons.externalLink className="size-3.5" />
                        </a>
                      </CardContent>
                    </Card>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <AlertModal
        isOpen={Boolean(confirmState)}
        loading={busy}
        title={confirmState?.title}
        description={confirmState?.description}
        confirmLabel="确认"
        variant={confirmState?.destructive ? "destructive" : "default"}
        onClose={() => setConfirmState(null)}
        onConfirm={() => {
          if (!confirmState) return;
          const resetMember = confirmState.onSuccessResetMember;
          const payload = confirmState.body;
          setConfirmState(null);
          void run(payload, () => {
            if (resetMember) memberForm.reset();
          });
        }}
      />
    </PageContainer>
  );
}

export function PlatformSkeleton() {
  return (
    <div role="status" aria-label="开放平台数据加载中" className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: 5 }).map((_, index) => (
          <Skeleton key={index} className="h-9 w-24 rounded-md" />
        ))}
      </div>
      <div className="space-y-3">
        {Array.from({ length: 2 }).map((_, index) => (
          <Card key={index} className="shadow-none">
            <CardHeader>
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-4 w-56" />
            </CardHeader>
            <CardContent className="space-y-3">
              <Skeleton className="h-20 w-full rounded-lg" />
              <div className="flex gap-2">
                <Skeleton className="h-9 w-28 rounded-md" />
                <Skeleton className="h-9 w-20 rounded-md" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
