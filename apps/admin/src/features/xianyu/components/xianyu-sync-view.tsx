"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { syncDashboard } from "@wuliuqi/domain";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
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
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { requestJson } from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";
import { useAppForm } from "@/lib/form";
import { PublicationTasks } from "./publication-tasks";
import { channelLabel } from "@/lib/channel-label";
import { cn } from "@/lib/utils";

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

const syncSettingsSchema = z.object({
  enabled: z.boolean(),
  push: z.boolean(),
  incremental: z.boolean(),
  full: z.boolean(),
  ai: z.boolean(),
  minutes: z
    .number({ error: "请输入增量间隔" })
    .min(1, "最小 1 分钟")
    .max(1440, "最大 1440 分钟"),
  retries: z
    .number({ error: "请输入最大重试次数" })
    .min(0, "不能小于 0")
    .max(3, "最大 3 次"),
});

function formatFieldValue(row: unknown, key: string) {
  const v = (row as Record<string, unknown>)[key];
  if (key === "status") return v === 22 ? "在售" : "下架";
  if (Array.isArray(v)) return v.join("\n");
  if (v === null || v === undefined) return "—";
  if (typeof v === "object") return JSON.stringify(v);
  if (typeof v === "string" || typeof v === "number" || typeof v === "boolean")
    return String(v);
  return "—";
}

export function XianyuSyncView({
  settingsOnly = false,
}: {
  settingsOnly?: boolean;
}) {
  const queryClient = useQueryClient();
  const syncQuery = useQuery({
    queryKey: ["xianyu", "sync"],
    queryFn: () => requestJson<Data>(endpoint),
  });

  const actionMutation = useMutation({
    mutationFn: (body: object) =>
      requestJson<Data>(endpoint, {
        method: "POST",
        body: JSON.stringify(body),
      }),
    onSuccess: (nextData) => {
      queryClient.setQueryData(["xianyu", "sync"], nextData);
      void queryClient.invalidateQueries({ queryKey: ["xianyu"] });
      toast.success("已处理，请核对同步记录");
    },
    onError: (err) => toast.error(errorMessage(err, "同步操作失败")),
  });

  const settingsForm = useAppForm({
    defaultValues: {
      enabled: false,
      push: false,
      incremental: false,
      full: false,
      ai: false,
      minutes: 5 as number | undefined,
      retries: 3 as number | undefined,
    },
    validators: {
      onSubmit: syncSettingsSchema,
    },
    onSubmit: async ({ value }) => {
      await actionMutation.mutateAsync({
        action: "settings",
        options: {
          enabled: value.enabled,
          push: value.push,
          incremental: value.incremental,
          full: value.full,
          ai: value.ai,
          minutes: value.minutes ?? 5,
          retries: value.retries ?? 3,
        },
      });
    },
  });

  const data = syncQuery.data;

  useEffect(() => {
    if (!data?.options) return;
    settingsForm.reset({
      enabled: data.options.enabled,
      push: data.options.push,
      incremental: data.options.incremental,
      full: data.options.full,
      ai: data.options.ai,
      minutes: data.options.minutes,
      retries: data.options.retries,
    });
  }, [data?.options, settingsForm]);

  const busy = actionMutation.isPending || syncQuery.isFetching;

  if (settingsOnly)
    return data ? (
      <details className="space-y-2">
        <summary className="cursor-pointer">
          同步设置 · {data.options.enabled ? "已开启" : "已暂停"}
        </summary>{" "}
        <Card className="shadow-none">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">同步策略与调度</CardTitle>
                <CardDescription className="mt-1">
                  {data.options.enabled ? "同步已开启" : "同步已暂停"} · 待处理{" "}
                  {data.queued} · 最近增量扫描{" "}
                  {data.cursor
                    ? new Date(data.cursor * 1000).toLocaleString()
                    : "暂无"}{" "}
                  · 全量扫描 {data.fullDay || "暂无"}
                </CardDescription>
              </div>
              <div className="flex gap-2">
                {(["incremental", "full"] as const).map((manual) => (
                  <Button
                    size="sm"
                    variant="outline"
                    key={manual}
                    disabled={busy || !data.options.enabled}
                    onClick={() =>
                      actionMutation.mutate({ action: "scan", manual })
                    }
                  >
                    立即{labels[manual]}
                  </Button>
                ))}
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                void settingsForm.handleSubmit();
              }}
            >
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <settingsForm.AppField name="enabled">
                  {(field) => (
                    <field.CheckboxField label="同步总开关" disabled={busy} />
                  )}
                </settingsForm.AppField>
                <settingsForm.AppField name="push">
                  {(field) => (
                    <field.CheckboxField
                      label={labels.push ?? "消息推送"}
                      disabled={busy}
                    />
                  )}
                </settingsForm.AppField>
                <settingsForm.AppField name="incremental">
                  {(field) => (
                    <field.CheckboxField
                      label={labels.incremental ?? "增量扫描"}
                      disabled={busy}
                    />
                  )}
                </settingsForm.AppField>
                <settingsForm.AppField name="full">
                  {(field) => (
                    <field.CheckboxField
                      label={labels.full ?? "全量核对"}
                      disabled={busy}
                    />
                  )}
                </settingsForm.AppField>
                <settingsForm.AppField name="ai">
                  {(field) => (
                    <field.CheckboxField label="AI 属性建议" disabled={busy} />
                  )}
                </settingsForm.AppField>
              </div>

              <div className="flex flex-wrap items-start gap-4">
                <div className="w-36">
                  <settingsForm.AppField name="minutes">
                    {(field) => (
                      <field.TextField
                        label="增量间隔（分钟）"
                        required
                        type="number"
                        min={1}
                        max={1440}
                        disabled={busy}
                      />
                    )}
                  </settingsForm.AppField>
                </div>
                <div className="w-32">
                  <settingsForm.AppField name="retries">
                    {(field) => (
                      <field.TextField
                        label="最多重试"
                        required
                        type="number"
                        min={0}
                        max={3}
                        disabled={busy}
                      />
                    )}
                  </settingsForm.AppField>
                </div>
                <div className="pt-6">
                  <settingsForm.AppForm>
                    <settingsForm.SubmitButton disabled={busy}>
                      保存设置
                    </settingsForm.SubmitButton>
                  </settingsForm.AppForm>
                </div>
              </div>
            </form>
            <p className="text-muted-foreground text-xs">
              暂停后推送仍会入库。扫描按批执行，剩余任务由定时调度继续处理。失败的扫描需先重试。
            </p>
          </CardContent>
        </Card>
      </details>
    ) : (
      <p>{syncQuery.error ? "加载同步设置失败" : "加载同步设置…"}</p>
    );
  return (
    <PageContainer
      pageTitle="闲鱼同步日志"
      pageDescription="管理同步告警、增量/全量扫描策略、冲突裁决与重试队列。"
      pageHeaderAction={
        <>
          <Link
            href="/dashboard/xianyu"
            className={cn(buttonVariants({ variant: "outline" }))}
          >
            <Icons.chevronLeft className="size-4" />
            返回商品管理
          </Link>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() =>
              void queryClient.invalidateQueries({ queryKey: ["xianyu"] })
            }
          >
            <Icons.refresh
              className={cn("size-4", syncQuery.isFetching && "animate-spin")}
            />
            刷新
          </Button>
        </>
      }
    >
      <div className="space-y-5 text-sm">
        <AttemptLog />
        <details id="publications" open>
          <summary className="mb-3 cursor-pointer">发布异常与重试</summary>
          <PublicationTasks />
        </details>
        {syncQuery.isError ? (
          <Alert variant="destructive">
            <Icons.alertCircle className="size-4" />
            <AlertDescription>
              {errorMessage(syncQuery.error, "加载同步日志失败")}
            </AlertDescription>
          </Alert>
        ) : null}

        {syncQuery.isLoading && !data ? (
          <XianyuSyncSkeleton />
        ) : data ? (
          <div
            aria-busy={syncQuery.isFetching || undefined}
            className={cn(
              "space-y-5 transition-opacity",
              syncQuery.isFetching && "opacity-60 delay-150",
            )}
          >
            <Card id="alerts" className="shadow-none">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">站内告警</CardTitle>
                  <Badge
                    variant={
                      data.alerts.count > 0 ? "destructive" : "secondary"
                    }
                  >
                    {data.alerts.count} 条待确认
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {data.alerts.list.length === 0 ? (
                  <Empty className="border-0 py-6">
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        <Icons.checks />
                      </EmptyMedia>
                      <EmptyTitle>当前没有未解决的告警</EmptyTitle>
                      <EmptyDescription>
                        所有闲鱼同步通道与商品映射均运行正常。
                      </EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                ) : (
                  data.alerts.list.map((a) => (
                    <div
                      className="border-border flex flex-wrap items-center gap-3 border-t pt-3 first:border-t-0 first:pt-0"
                      key={a.key}
                    >
                      <span
                        className={cn(
                          "flex-1",
                          a.acknowledgedBy
                            ? "text-muted-foreground"
                            : "text-destructive font-medium",
                        )}
                      >
                        {a.message}
                      </span>
                      <time className="text-muted-foreground text-xs">
                        {new Date(a.updatedAt).toLocaleString()}
                      </time>
                      {a.accountId ? (
                        <Link
                          className="text-primary text-xs underline underline-offset-2"
                          href={`/dashboard/xianyu/operations?accountId=${a.accountId}`}
                        >
                          商品历史
                        </Link>
                      ) : null}
                      {a.productId ? (
                        <Link
                          className="text-primary text-xs underline underline-offset-2"
                          href={`/dashboard/xianyu/sync?accountId=${a.productId}`}
                        >
                          管家 {a.productId} · 核对关联
                        </Link>
                      ) : null}
                      {a.key.startsWith("publication/") ? (
                        <Link
                          className="text-primary text-xs underline underline-offset-2"
                          href="#publications"
                        >
                          发布任务
                        </Link>
                      ) : null}
                      {a.key.startsWith("urgent/") ? (
                        <Badge variant="destructive">立即处理</Badge>
                      ) : a.acknowledgedBy ? (
                        <Badge variant="outline">
                          成员 #{a.acknowledgedBy} 已知悉
                        </Badge>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busy}
                          onClick={() =>
                            actionMutation.mutate({
                              action: "ack",
                              key: a.key,
                              version: a.updatedAt,
                            })
                          }
                        >
                          标为已知悉
                        </Button>
                      )}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            {data.conflicts.length > 0 ? (
              <div className="space-y-3">
                <h2 className="text-base font-semibold">
                  待裁决冲突 · {data.conflicts.length}
                </h2>
                {data.conflicts.map((c) => (
                  <Card key={c.version} className="shadow-none">
                    <CardHeader>
                      <CardTitle className="text-base">
                        管家商品 {c.productId}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {Object.keys(labels)
                        .filter(
                          (k) =>
                            JSON.stringify(
                              (c.local as Record<string, unknown>)[k],
                            ) !==
                            JSON.stringify(
                              (c.remote as Record<string, unknown>)[k],
                            ),
                        )
                        .map((k) => (
                          <div
                            key={k}
                            className="grid grid-cols-2 gap-3 break-all"
                          >
                            <strong className="col-span-2">{labels[k]}</strong>
                            <p>后台 · {formatFieldValue(c.local, k)}</p>
                            <p>闲鱼 · {formatFieldValue(c.remote, k)}</p>
                          </div>
                        ))}
                      <div className="flex gap-2">
                        {(["local", "remote"] as const).map((side) => (
                          <Button
                            key={side}
                            size="sm"
                            disabled={busy || !data.options.enabled}
                            onClick={() =>
                              actionMutation.mutate({
                                action: "resolve",
                                resolution: {
                                  productId: c.productId,
                                  version: c.version,
                                  choices: Object.fromEntries(
                                    c.fields.map((k) => [k, side]),
                                  ),
                                },
                              })
                            }
                          >
                            {side === "local"
                              ? "以后台为准，覆盖闲鱼"
                              : "以闲鱼为准，更新后台"}
                          </Button>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : null}

            <div className="grid gap-4 lg:grid-cols-2">
              {(["errors", "history"] as const).map((tab) => (
                <Card id={tab} key={tab} className="shadow-none">
                  <CardHeader>
                    <CardTitle className="text-base">
                      {tab === "errors" ? "待重试异常" : "最近同步记录"}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {data[tab].length === 0 ? (
                      <Empty className="border-0 py-6">
                        <EmptyHeader>
                          <EmptyMedia variant="icon">
                            {tab === "errors" ? (
                              <Icons.checks />
                            ) : (
                              <Icons.history />
                            )}
                          </EmptyMedia>
                          <EmptyTitle>
                            {tab === "errors"
                              ? "暂无待重试异常"
                              : "暂无同步记录"}
                          </EmptyTitle>
                          <EmptyDescription>
                            {tab === "errors"
                              ? "当前没有失败待重试的同步任务。"
                              : "执行同步或收到闲鱼推送后将在此展示历史记录。"}
                          </EmptyDescription>
                        </EmptyHeader>
                      </Empty>
                    ) : (
                      data[tab].map((t) => (
                        <div
                          key={t.id}
                          className="border-border flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs first:border-t-0 first:pt-0"
                        >
                          <div className="space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge
                                variant={
                                  t.state === "failed"
                                    ? "destructive"
                                    : "secondary"
                                }
                              >
                                {labels[t.state] ?? t.state}
                              </Badge>
                              <span className="font-medium">
                                {labels[t.source] ?? t.source} ·{" "}
                                {t.productId || "列表"}
                              </span>
                              {t.attempts ? (
                                <span className="text-muted-foreground">
                                  失败 {t.attempts} 次
                                </span>
                              ) : null}
                            </div>
                            <p className="text-muted-foreground">{t.message}</p>
                            <p className="text-muted-foreground">
                              {new Date(t.updatedAt).toLocaleString()}
                            </p>
                          </div>
                          {t.state === "failed" ? (
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={busy}
                              onClick={() =>
                                actionMutation.mutate({
                                  action: "retry",
                                  id: t.id,
                                })
                              }
                            >
                              重新入队
                            </Button>
                          ) : null}
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </PageContainer>
  );
}

export function XianyuSyncSkeleton() {
  return (
    <div role="status" aria-label="闲鱼同步数据加载中" className="space-y-4">
      <Card className="shadow-none">
        <CardHeader>
          <div className="flex items-center justify-between">
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-5 w-20 rounded-full" />
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </CardContent>
      </Card>
      <Card className="shadow-none">
        <CardHeader>
          <Skeleton className="h-5 w-28" />
          <Skeleton className="h-4 w-64" />
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-9 w-full" />
            </div>
          ))}
        </CardContent>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 2 }).map((_, i) => (
          <Card key={i} className="shadow-none">
            <CardHeader>
              <Skeleton className="h-5 w-28" />
            </CardHeader>
            <CardContent className="space-y-3">
              {Array.from({ length: 3 }).map((__, j) => (
                <div key={j} className="space-y-1.5">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-3.5 w-64" />
                </div>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

function AttemptLog() {
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [page, setPage] = useState(1);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("accountId");
    if (id) setFilters({ account: id });
  }, []);
  const query = useQuery({
    queryKey: ["xianyu", "logs", filters, page],
    queryFn: () =>
      requestJson<
        Awaited<ReturnType<typeof import("@wuliuqi/domain").syncLogs>>
      >(
        "/api/xianyu?view=logs&" +
          new URLSearchParams({ ...filters, page: String(page) }),
      ),
    placeholderData: keepPreviousData,
  });
  return (
    <Card>
      <CardHeader>
        <CardTitle>双向同步记录</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <form
          key={filters.account}
          className="flex flex-wrap gap-2 [&_input]:border [&_select]:border [&_input]:p-2 [&_select]:p-2 [&_select]:bg-background"
          onSubmit={(e) => {
            e.preventDefault();
            const f = Object.fromEntries(
              new FormData(e.currentTarget),
            ) as Record<string, string>;
            for (const k of Object.keys(f)) if (!f[k]) delete f[k];
            for (const k of ["from", "to"])
              if (f[k])
                f[k] = new Date(
                  f[k] + (k === "from" ? "T00:00:00" : "T24:00:00"),
                ).toISOString();
            setFilters(f);
            setPage(1);
          }}
        >
          <input
            name="account"
            placeholder="账号编号、ID 或管家编号"
            defaultValue={filters.account}
          />
          <input name="shopId" placeholder="店铺授权编号" />
          <input type="date" name="from" aria-label="开始日期" />
          <input type="date" name="to" aria-label="结束日期" />
          <select name="direction" aria-label="方向">
            <option value="">全部方向</option>
            <option value="in">闲鱼 → 后台</option>
            <option value="out">后台 → 闲鱼</option>
            <option value="system">系统</option>
          </select>
          <select name="result" aria-label="结果">
            <option value="">全部结果</option>
            <option value="done">成功</option>
            <option value="failed">失败</option>
            <option value="pending">待确认</option>
            <option value="unknown">未知</option>
            <option value="conflict">冲突</option>
          </select>
          <Button type="submit">查询</Button>
        </form>
        {query.error && (
          <p role="alert" className="text-destructive text-sm">
            {errorMessage(query.error, "查询失败")}
          </p>
        )}
        {query.isLoading ? (
          <div role="status" aria-label="同步记录加载中" className="space-y-2">
            {Array.from({ length: 5 }).map((_, index) => (
              <div
                key={index}
                className="border-border flex items-center gap-3 border-t py-2.5"
              >
                <Skeleton className="h-4 w-36" />
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-4 flex-1" />
              </div>
            ))}
          </div>
        ) : query.data && query.data.list.length === 0 ? (
          <Empty className="border-0 py-6">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Icons.search />
              </EmptyMedia>
              <EmptyTitle>暂无匹配的同步记录</EmptyTitle>
              <EmptyDescription>
                尝试调整筛选条件，或等待新的同步任务产生记录。
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div
            aria-busy={query.isFetching || undefined}
            className={cn(
              "transition-opacity",
              query.isFetching && "opacity-60 delay-150",
            )}
          >
            {query.data?.list.map((l) => (
              <details key={l.id} className="border-t py-2">
                <summary className="cursor-pointer">
                  {new Date(l.createdAt).toLocaleString()} ·{" "}
                  {l.serialNumber ?? l.productId ?? "系统"} ·{" "}
                  {l.direction === "in"
                    ? "闲鱼 → 后台"
                    : l.direction === "out"
                      ? "后台 → 闲鱼"
                      : "系统"}{" "}
                  · {l.action} ·{" "}
                  <b className={l.result !== "done" ? "text-destructive" : ""}>
                    {channelLabel(l.result)}
                  </b>{" "}
                  {l.message}
                </summary>
                <p>
                  店铺 {l.shopId ?? "—"} · 商品 {l.productId ?? "—"} · 来源{" "}
                  {l.source} · 重试 {l.attempt} 次 · 任务 {l.taskId ?? "—"}
                </p>
                {l.changes != null && (
                  <pre className="bg-muted overflow-auto p-3 text-xs">
                    {JSON.stringify(l.changes, null, 2)}
                  </pre>
                )}
                {l.result !== "done" && (
                  <Link
                    className="underline"
                    href={l.direction === "out" ? "#publications" : "#errors"}
                  >
                    核对与重试
                  </Link>
                )}
              </details>
            ))}
          </div>
        )}
        <div className="flex items-center gap-3">
          <Button
            size="sm"
            variant="outline"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            上一页
          </Button>
          第 {page} 页 · 共 {query.data?.count ?? 0} 条
          <Button
            size="sm"
            variant="outline"
            disabled={page * 30 >= (query.data?.count ?? 0)}
            onClick={() => setPage(page + 1)}
          >
            下一页
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
