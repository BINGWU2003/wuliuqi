"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
import { Skeleton } from "@/components/ui/skeleton";
import { requestJson } from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";
import { useAppForm } from "@/lib/form";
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
    .max(5, "最大 5 次"),
});

const mockEditSchema = z.object({
  id: z.string().trim().min(1, "请输入管家商品 ID"),
  title: z.string(),
  price: z.union([z.number().min(0.01, "售价需大于 0"), z.undefined()]),
  status: z.string(),
  notify: z.boolean(),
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

export function XianyuSyncView() {
  const queryClient = useQueryClient();
  const [choices, setChoices] = useState<
    Record<string, Record<string, string>>
  >({});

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
      void queryClient.invalidateQueries({ queryKey: ["xianyu", "alerts"] });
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
      minutes: 10 as number | undefined,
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
          minutes: value.minutes ?? 10,
          retries: value.retries ?? 3,
        },
      });
    },
  });

  const mockForm = useAppForm({
    defaultValues: {
      id: "10001",
      title: "",
      price: undefined as number | undefined,
      status: "",
      notify: true,
    },
    validators: {
      onSubmit: mockEditSchema,
    },
    onSubmit: async ({ value }) => {
      await actionMutation.mutateAsync({
        action: "mock",
        productId: value.id.trim(),
        title: value.title.trim() || undefined,
        price:
          value.price !== undefined ? Math.round(value.price * 100) : undefined,
        status: value.status ? Number(value.status) : undefined,
        notify: value.notify,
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

  return (
    <PageContainer
      pageTitle="闲鱼同步中心"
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
            onClick={() => void syncQuery.refetch()}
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
        {syncQuery.isError ? (
          <Alert variant="destructive">
            <Icons.alertCircle className="size-4" />
            <AlertDescription>
              {errorMessage(syncQuery.error, "加载同步中心失败")}
            </AlertDescription>
          </Alert>
        ) : null}

        {syncQuery.isLoading && !data ? (
          <div className="space-y-4">
            <Skeleton className="h-36 w-full rounded-xl" />
            <Skeleton className="h-44 w-full rounded-xl" />
            <Skeleton className="h-44 w-full rounded-xl" />
          </div>
        ) : data ? (
          <>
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
                  <p className="text-muted-foreground">当前没有未解决的告警</p>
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
                          href={`/dashboard/xianyu/operations?productId=${a.productId}`}
                        >
                          管家 {a.productId} · 核对关联
                        </Link>
                      ) : null}
                      {a.key.startsWith("publication/") ? (
                        <Link
                          className="text-primary text-xs underline underline-offset-2"
                          href="/dashboard/xianyu?view=publications"
                        >
                          发布记录
                        </Link>
                      ) : null}
                      {a.acknowledgedBy ? (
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

            {data.mock ? (
              <Card className="shadow-none">
                <CardContent className="pt-5">
                  <details>
                    <summary className="cursor-pointer font-semibold">
                      本地模拟 · 在闲鱼 App 修改商品
                    </summary>
                    <form
                      className="mt-4 grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-6"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void mockForm.handleSubmit();
                      }}
                    >
                      <mockForm.AppField name="id">
                        {(field) => (
                          <field.TextField label="管家商品 ID" required />
                        )}
                      </mockForm.AppField>
                      <mockForm.AppField name="title">
                        {(field) => (
                          <field.TextField label="新标题" placeholder="选填" />
                        )}
                      </mockForm.AppField>
                      <mockForm.AppField name="price">
                        {(field) => (
                          <field.TextField
                            label="售价（元）"
                            type="number"
                            min={0.01}
                            step="0.01"
                            placeholder="选填"
                          />
                        )}
                      </mockForm.AppField>
                      <mockForm.AppField name="status">
                        {(field) => (
                          <field.SelectField
                            label="模拟状态"
                            options={[
                              { value: "", label: "状态不变" },
                              { value: "22", label: "上架" },
                              { value: "31", label: "下架" },
                              { value: "33", label: "售出" },
                            ]}
                          />
                        )}
                      </mockForm.AppField>
                      <div className="sm:pt-7">
                        <mockForm.AppField name="notify">
                          {(field) => <field.CheckboxField label="模拟推送" />}
                        </mockForm.AppField>
                      </div>
                      <div className="sm:pt-6">
                        <mockForm.AppForm>
                          <mockForm.SubmitButton
                            disabled={busy}
                            className="w-full"
                          >
                            修改模拟商品
                          </mockForm.SubmitButton>
                        </mockForm.AppForm>
                      </div>
                    </form>
                  </details>
                </CardContent>
              </Card>
            ) : null}

            <Card className="shadow-none">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">同步策略与调度</CardTitle>
                    <CardDescription className="mt-1">
                      {data.options.enabled ? "同步已开启" : "同步已暂停"} ·
                      待处理 {data.queued} · 最近增量扫描{" "}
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
                        <field.CheckboxField
                          label="同步总开关"
                          disabled={busy}
                        />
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
                        <field.CheckboxField
                          label="AI 属性建议"
                          disabled={busy}
                        />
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
                            max={5}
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
                      {c.fields.map((k) => (
                        <fieldset key={k} className="space-y-2">
                          <legend className="font-medium">{labels[k]}</legend>
                          <p className="text-muted-foreground text-xs break-all">
                            上次同步：{formatFieldValue(c.baseline, k)}
                          </p>
                          <div className="grid gap-2 md:grid-cols-2">
                            {(["local", "remote"] as const).map((side) => (
                              <label
                                key={side}
                                className="has-checked:border-primary has-checked:bg-accent/40 cursor-pointer rounded-lg border p-3 text-xs break-all whitespace-pre-wrap transition-colors"
                              >
                                <input
                                  type="radio"
                                  className="mr-2"
                                  name={c.version + k}
                                  onChange={() =>
                                    setChoices((v) => ({
                                      ...v,
                                      [c.version]: {
                                        ...v[c.version],
                                        [k]: side,
                                      },
                                    }))
                                  }
                                />
                                <strong>
                                  {side === "local" ? "后台" : "闲鱼"}
                                </strong>{" "}
                                · {formatFieldValue(c[side], k)}
                              </label>
                            ))}
                          </div>
                        </fieldset>
                      ))}
                      <Button
                        size="sm"
                        disabled={
                          busy ||
                          !data.options.enabled ||
                          c.fields.some((k) => !choices[c.version]?.[k])
                        }
                        onClick={() =>
                          actionMutation.mutate({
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
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : null}

            <div className="grid gap-4 lg:grid-cols-2">
              {(["errors", "history"] as const).map((tab) => (
                <Card key={tab} className="shadow-none">
                  <CardHeader>
                    <CardTitle className="text-base">
                      {tab === "errors" ? "待重试异常" : "最近同步记录"}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {data[tab].length === 0 ? (
                      <p className="text-muted-foreground">暂无记录</p>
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
          </>
        ) : null}
      </div>
    </PageContainer>
  );
}
