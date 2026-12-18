"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { syncDashboard } from "@wuliuqi/domain";
import Link from "next/link";
import { parseAsInteger, parseAsString, useQueryStates } from "nuqs";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { DataTableSkeleton } from "@/components/data-table/data-table-skeleton";
import { Icons, type Icon } from "@/components/icons";
import PageContainer from "@/components/layout/page-container";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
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
import { LoadingButton } from "@/components/ui/loading-button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  XIANYU_SYNC_ENDPOINT,
  XIANYU_SYNC_LABELS,
} from "@/features/xianyu/constants";
import { requestJson } from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";
import { cn } from "@/lib/utils";
import {
  PublicationTasks,
  usePublicationTasksQuery,
} from "./publication-tasks";
import { XianyuAttemptLogTab } from "./xianyu-attempt-log-tab";
import {
  XianyuConflictSheet,
  type XianyuConflict,
} from "./xianyu-conflict-sheet";
import { XianyuSyncSettingsSheet } from "./xianyu-sync-settings-sheet";

type SyncData = Awaited<ReturnType<typeof syncDashboard>>;
type SyncTab = "logs" | "alerts" | "publications" | "conflicts" | "queue";

const VALID_TABS = new Set<SyncTab>([
  "logs",
  "alerts",
  "publications",
  "conflicts",
  "queue",
]);

function mapHashToTab(hash: string): SyncTab | null {
  if (hash === "#alerts") return "alerts";
  if (hash === "#publications") return "publications";
  if (hash === "#errors" || hash === "#history") return "queue";
  if (hash === "#conflicts") return "conflicts";
  return null;
}

export function XianyuSyncView() {
  const queryClient = useQueryClient();
  const [params, setParams] = useQueryStates(
    {
      tab: parseAsString.withDefault("logs"),
      account: parseAsString.withDefault(""),
      logPage: parseAsInteger.withDefault(1),
    },
    { shallow: true },
  );

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [selectedConflict, setSelectedConflict] =
    useState<XianyuConflict | null>(null);

  const activeTab: SyncTab = VALID_TABS.has(params.tab as SyncTab)
    ? (params.tab as SyncTab)
    : "logs";

  useEffect(() => {
    const syncHash = () => {
      const target = mapHashToTab(window.location.hash);
      if (target) {
        void setParams({ tab: target });
      }
    };
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, [setParams]);

  const syncQuery = useQuery({
    queryKey: ["xianyu", "sync"],
    queryFn: () => requestJson<SyncData>(XIANYU_SYNC_ENDPOINT),
  });

  const publicationsQuery = usePublicationTasksQuery();

  const actionMutation = useMutation({
    mutationFn: (body: object) =>
      requestJson<SyncData>(XIANYU_SYNC_ENDPOINT, {
        method: "POST",
        body: JSON.stringify(body),
      }),
    onSuccess: (nextData, variables) => {
      queryClient.setQueryData(["xianyu", "sync"], nextData);
      void queryClient.invalidateQueries({ queryKey: ["xianyu"] });
      const action = (variables as { action?: string }).action;
      if (action === "resolve") {
        setSelectedConflict(null);
        toast.success("冲突裁决已提交，正在同步更新");
      } else if (action === "ack") {
        toast.success("已标记告警为已知悉");
      } else {
        toast.success("已重新入队，请稍后核对同步记录");
      }
    },
    onError: (err) => toast.error(errorMessage(err, "同步操作失败")),
  });

  const data = syncQuery.data;
  const alertsCount = data?.alerts.count ?? 0;
  const conflictsCount = data?.conflicts.length ?? 0;
  const errorsCount = data?.errors.length ?? 0;
  const publicationsCount = publicationsQuery.data?.result.list.length ?? 0;
  const isRefreshing = syncQuery.isFetching || publicationsQuery.isFetching;

  const pendingAction = actionMutation.isPending
    ? (actionMutation.variables as {
        action?: string;
        key?: string;
        id?: string;
      })
    : undefined;

  const kpiCards: Array<{
    tab: SyncTab;
    title: string;
    value: number;
    badge: string;
    highlight: boolean;
    footer: string;
    icon: Icon;
  }> = [
    {
      tab: "alerts",
      title: "待确认告警",
      value: alertsCount,
      badge: alertsCount > 0 ? "需关注" : "正常",
      highlight: alertsCount > 0,
      footer: `共 ${data?.alerts.list.length ?? 0} 条站内告警记录`,
      icon: Icons.notification,
    },
    {
      tab: "conflicts",
      title: "待裁决冲突",
      value: conflictsCount,
      badge: conflictsCount > 0 ? "待处理" : "无冲突",
      highlight: conflictsCount > 0,
      footer: "支持按字段逐项对比与裁决",
      icon: Icons.warning,
    },
    {
      tab: "queue",
      title: "待重试异常",
      value: errorsCount,
      badge: `队列 ${data?.queued ?? 0}`,
      highlight: errorsCount > 0,
      footer: `最近同步记录 ${data?.history.length ?? 0} 条`,
      icon: Icons.refresh,
    },
    {
      tab: "publications",
      title: "待处理发布任务",
      value: publicationsCount,
      badge: publicationsQuery.data?.result.enabled
        ? "已启用写入"
        : "未启用写入",
      highlight: publicationsCount > 0,
      footer: "涵盖上架更新、下架与异常恢复",
      icon: Icons.send,
    },
  ];

  return (
    <PageContainer
      pageTitle="同步日志"
      pageDescription="集中监控双向同步记录、站内告警、发布重试、字段冲突裁决与同步队列。"
      pageHeaderAction={
        <>
          <Button variant="outline" onClick={() => setSettingsOpen(true)}>
            <Icons.settings className="size-4" />
            同步设置
            {data ? (
              <Badge
                variant={data.options.enabled ? "default" : "secondary"}
                className="ml-1 h-4 px-1.5 text-[10px]"
              >
                {data.options.enabled ? "已开启" : "已暂停"}
              </Badge>
            ) : null}
          </Button>
          <Link
            href="/dashboard/xianyu"
            className={cn(buttonVariants({ variant: "outline" }))}
          >
            <Icons.forms className="size-4" />
            待审核商品
          </Link>
          <LoadingButton
            variant="outline"
            loading={isRefreshing}
            loadingLabel="刷新中…"
            onClick={() =>
              void queryClient.invalidateQueries({ queryKey: ["xianyu"] })
            }
          >
            <Icons.refresh className="size-4" />
            刷新
          </LoadingButton>
        </>
      }
    >
      <div className="flex flex-1 flex-col gap-5">
        {syncQuery.isError ? (
          <Alert variant="destructive">
            <Icons.alertCircle className="size-4" />
            <AlertDescription>
              {errorMessage(syncQuery.error, "加载同步状态失败")}
            </AlertDescription>
          </Alert>
        ) : null}

        {/* Top KPI Overview Cards */}
        {syncQuery.isLoading && !data ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <Card key={index}>
                <CardHeader>
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="mt-2 h-8 w-20" />
                  <CardAction>
                    <Skeleton className="h-5 w-14 rounded-full" />
                  </CardAction>
                </CardHeader>
                <CardFooter>
                  <Skeleton className="h-3 w-36" />
                </CardFooter>
              </Card>
            ))}
          </div>
        ) : (
          <div className="*:data-[slot=card]:from-primary/5 *:data-[slot=card]:to-card dark:*:data-[slot=card]:bg-card grid grid-cols-1 gap-4 *:data-[slot=card]:bg-gradient-to-t *:data-[slot=card]:shadow-xs sm:grid-cols-2 xl:grid-cols-4">
            {kpiCards.map((card) => {
              const Icon = card.icon;
              const isCurrent = activeTab === card.tab;
              return (
                <Card
                  key={card.tab}
                  className={cn(
                    "@container/card cursor-pointer transition-colors hover:border-primary/40",
                    isCurrent && "border-primary/60",
                  )}
                  onClick={() => void setParams({ tab: card.tab })}
                >
                  <CardHeader>
                    <CardDescription className="flex items-center gap-1.5">
                      <Icon className="size-4" />
                      {card.title}
                    </CardDescription>
                    <CardTitle className="text-2xl font-semibold tabular-nums @[250px]/card:text-3xl">
                      {card.value}
                    </CardTitle>
                    <CardAction>
                      <Badge
                        variant={card.highlight ? "destructive" : "outline"}
                        className="tabular-nums"
                      >
                        {card.badge}
                      </Badge>
                    </CardAction>
                  </CardHeader>
                  <CardFooter className="text-muted-foreground text-xs">
                    {card.footer}
                  </CardFooter>
                </Card>
              );
            })}
          </div>
        )}

        {/* Main Tabbed Workspace */}
        <Tabs
          value={activeTab}
          onValueChange={(value) => void setParams({ tab: value })}
          className="flex flex-1 flex-col gap-4"
        >
          <TabsList className="h-auto w-fit flex-wrap">
            <TabsTrigger value="logs">双向同步记录</TabsTrigger>
            <TabsTrigger value="alerts">
              站内告警
              {alertsCount > 0 ? (
                <Badge
                  variant="destructive"
                  className="ml-1.5 h-4 px-1.5 text-[10px] tabular-nums"
                >
                  {alertsCount}
                </Badge>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="publications">
              发布任务
              {publicationsCount > 0 ? (
                <Badge
                  variant="secondary"
                  className="ml-1.5 h-4 px-1.5 text-[10px] tabular-nums"
                >
                  {publicationsCount}
                </Badge>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="conflicts">
              冲突裁决
              {conflictsCount > 0 ? (
                <Badge
                  variant="destructive"
                  className="ml-1.5 h-4 px-1.5 text-[10px] tabular-nums"
                >
                  {conflictsCount}
                </Badge>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="queue">
              同步队列与异常
              {errorsCount > 0 ? (
                <Badge
                  variant="destructive"
                  className="ml-1.5 h-4 px-1.5 text-[10px] tabular-nums"
                >
                  {errorsCount}
                </Badge>
              ) : null}
            </TabsTrigger>
          </TabsList>

          {/* Tab 1: Bidirectional Sync Attempt Logs */}
          <TabsContent value="logs" className="mt-0 flex flex-1 flex-col">
            <XianyuAttemptLogTab
              onSwitchTab={(target) => void setParams({ tab: target })}
            />
          </TabsContent>

          {/* Tab 2: In-app Alerts */}
          <TabsContent value="alerts" className="mt-0">
            <Card className="shadow-none">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">站内告警</CardTitle>
                    <CardDescription>
                      同步失败、映射异常或紧急发布提醒会第一时间推送到此。
                    </CardDescription>
                  </div>
                  <Badge
                    variant={alertsCount > 0 ? "destructive" : "secondary"}
                  >
                    {alertsCount} 条待确认
                  </Badge>
                </div>
              </CardHeader>
              <CardContent
                aria-busy={syncQuery.isFetching || undefined}
                className={cn(
                  "space-y-3 transition-opacity",
                  syncQuery.isFetching && "opacity-60 delay-150",
                )}
              >
                {syncQuery.isLoading && !data ? (
                  <div className="space-y-3">
                    {Array.from({ length: 3 }).map((_, idx) => (
                      <Skeleton key={idx} className="h-14 w-full rounded-lg" />
                    ))}
                  </div>
                ) : !data || data.alerts.list.length === 0 ? (
                  <Empty className="border-0 py-8">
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
                  <div className="divide-border divide-y">
                    {data.alerts.list.map((alert) => (
                      <div
                        key={alert.key}
                        className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div
                            className={cn(
                              "text-sm",
                              alert.acknowledgedBy
                                ? "text-muted-foreground"
                                : "text-destructive font-medium",
                            )}
                          >
                            {alert.message}
                          </div>
                          <div className="text-muted-foreground flex flex-wrap items-center gap-3 text-xs">
                            <time>
                              {new Date(alert.updatedAt).toLocaleString()}
                            </time>
                            {alert.accountId ? (
                              <Link
                                className="text-primary underline underline-offset-4"
                                href={`/dashboard/xianyu/operations?accountId=${alert.accountId}`}
                              >
                                查看商品历史
                              </Link>
                            ) : null}
                            {alert.productId ? (
                              <button
                                type="button"
                                className="text-primary underline underline-offset-4"
                                onClick={() =>
                                  void setParams({
                                    tab: "logs",
                                    account: alert.productId ?? "",
                                    logPage: 1,
                                  })
                                }
                              >
                                管家 {alert.productId} · 查看同步记录
                              </button>
                            ) : null}
                            {alert.key.startsWith("publication/") ? (
                              <button
                                type="button"
                                className="text-primary underline underline-offset-4"
                                onClick={() =>
                                  void setParams({ tab: "publications" })
                                }
                              >
                                前往发布任务
                              </button>
                            ) : null}
                          </div>
                        </div>

                        <div className="shrink-0">
                          {alert.key.startsWith("urgent/") ? (
                            <Badge variant="destructive">立即处理</Badge>
                          ) : alert.acknowledgedBy ? (
                            <Badge variant="outline">
                              成员 #{alert.acknowledgedBy} 已知悉
                            </Badge>
                          ) : (
                            <LoadingButton
                              size="sm"
                              variant="outline"
                              loading={
                                pendingAction?.action === "ack" &&
                                pendingAction.key === alert.key
                              }
                              loadingLabel="处理中…"
                              disabled={actionMutation.isPending}
                              onClick={() =>
                                actionMutation.mutate({
                                  action: "ack",
                                  key: alert.key,
                                  version: alert.updatedAt,
                                })
                              }
                            >
                              标为已知悉
                            </LoadingButton>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Tab 3: Publication Tasks */}
          <TabsContent value="publications" className="mt-0">
            <PublicationTasks />
          </TabsContent>

          {/* Tab 4: Conflict Resolution */}
          <TabsContent value="conflicts" className="mt-0">
            {syncQuery.isLoading && !data ? (
              <div className="space-y-3">
                {Array.from({ length: 2 }).map((_, idx) => (
                  <Skeleton key={idx} className="h-32 w-full rounded-xl" />
                ))}
              </div>
            ) : !data || data.conflicts.length === 0 ? (
              <Empty className="border py-12">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <Icons.checks />
                  </EmptyMedia>
                  <EmptyTitle>暂无待裁决冲突</EmptyTitle>
                  <EmptyDescription>
                    后台与闲鱼两端字段目前保持一致，没有需要人工裁决的冲突。
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {data.conflicts.map((conflict) => (
                  <Card key={conflict.version} className="shadow-none">
                    <CardHeader className="pb-3">
                      <div className="flex items-center justify-between gap-2">
                        <CardTitle className="font-mono text-base">
                          管家商品 {conflict.productId}
                        </CardTitle>
                        <Badge variant="destructive">
                          {conflict.fields.length} 项字段冲突
                        </Badge>
                      </div>
                      <CardDescription>
                        两端均发生修改，请选择各字段保留的版本。
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap gap-1.5">
                        {conflict.fields.map((field) => (
                          <Badge key={field} variant="secondary">
                            {XIANYU_SYNC_LABELS[field] ?? field}
                          </Badge>
                        ))}
                      </div>
                      <Button
                        size="sm"
                        disabled={!data.options.enabled}
                        onClick={() => setSelectedConflict(conflict)}
                      >
                        <Icons.adjustments className="size-4" />
                        对比并裁决
                      </Button>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          {/* Tab 5: Retry Queue & Recent History */}
          <TabsContent value="queue" className="mt-0">
            <div
              aria-busy={syncQuery.isFetching || undefined}
              className={cn(
                "grid gap-4 transition-opacity lg:grid-cols-2",
                syncQuery.isFetching && "opacity-60 delay-150",
              )}
            >
              {(["errors", "history"] as const).map((section) => {
                const items = data?.[section] ?? [];
                return (
                  <Card key={section} className="shadow-none">
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-base">
                          {section === "errors" ? "待重试异常" : "最近同步记录"}
                        </CardTitle>
                        <Badge
                          variant={
                            section === "errors" && items.length > 0
                              ? "destructive"
                              : "secondary"
                          }
                        >
                          {items.length} 条
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {syncQuery.isLoading && !data ? (
                        <div className="space-y-3">
                          {Array.from({ length: 3 }).map((_, idx) => (
                            <Skeleton
                              key={idx}
                              className="h-14 w-full rounded-lg"
                            />
                          ))}
                        </div>
                      ) : items.length === 0 ? (
                        <Empty className="border-0 py-8">
                          <EmptyHeader>
                            <EmptyMedia variant="icon">
                              {section === "errors" ? (
                                <Icons.checks />
                              ) : (
                                <Icons.history />
                              )}
                            </EmptyMedia>
                            <EmptyTitle>
                              {section === "errors"
                                ? "暂无待重试异常"
                                : "暂无同步记录"}
                            </EmptyTitle>
                            <EmptyDescription>
                              {section === "errors"
                                ? "当前没有失败待重试的同步任务。"
                                : "执行同步或收到闲鱼推送后将在此展示历史记录。"}
                            </EmptyDescription>
                          </EmptyHeader>
                        </Empty>
                      ) : (
                        <div className="divide-border divide-y">
                          {items.map((item) => (
                            <div
                              key={item.id}
                              className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs first:pt-0 last:pb-0"
                            >
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <Badge
                                    variant={
                                      item.state === "failed"
                                        ? "destructive"
                                        : "secondary"
                                    }
                                  >
                                    {XIANYU_SYNC_LABELS[item.state] ??
                                      item.state}
                                  </Badge>
                                  <span className="font-medium">
                                    {XIANYU_SYNC_LABELS[item.source] ??
                                      item.source}{" "}
                                    · {item.productId || "列表"}
                                  </span>
                                  {item.attempts ? (
                                    <span className="text-muted-foreground">
                                      失败 {item.attempts} 次
                                    </span>
                                  ) : null}
                                </div>
                                {item.message ? (
                                  <p className="text-muted-foreground">
                                    {item.message}
                                  </p>
                                ) : null}
                                <p className="text-muted-foreground font-mono">
                                  {new Date(item.updatedAt).toLocaleString()}
                                </p>
                              </div>
                              {item.state === "failed" ? (
                                <LoadingButton
                                  size="sm"
                                  variant="outline"
                                  loading={
                                    pendingAction?.action === "retry" &&
                                    pendingAction.id === item.id
                                  }
                                  loadingLabel="入队中…"
                                  disabled={actionMutation.isPending}
                                  onClick={() =>
                                    actionMutation.mutate({
                                      action: "retry",
                                      id: item.id,
                                    })
                                  }
                                >
                                  重新入队
                                </LoadingButton>
                              ) : null}
                            </div>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </TabsContent>
        </Tabs>
      </div>

      {/* Sync Settings Sheet */}
      <XianyuSyncSettingsSheet
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
      />

      {/* Per-Field Conflict Resolution Sheet */}
      <XianyuConflictSheet
        conflict={selectedConflict}
        syncEnabled={Boolean(data?.options.enabled)}
        submitting={
          actionMutation.isPending && pendingAction?.action === "resolve"
        }
        onClose={() => setSelectedConflict(null)}
        onResolve={(resolution) =>
          actionMutation.mutate({ action: "resolve", resolution })
        }
      />
    </PageContainer>
  );
}

export function XianyuSyncSkeleton() {
  return (
    <div role="status" aria-label="同步日志加载中" className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Card key={index}>
            <CardHeader>
              <Skeleton className="h-4 w-24" />
              <Skeleton className="mt-2 h-8 w-20" />
              <CardAction>
                <Skeleton className="h-5 w-14 rounded-full" />
              </CardAction>
            </CardHeader>
            <CardFooter>
              <Skeleton className="h-3 w-36" />
            </CardFooter>
          </Card>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: 5 }).map((_, index) => (
          <Skeleton key={index} className="h-9 w-28 rounded-md" />
        ))}
      </div>
      <DataTableSkeleton
        columnCount={7}
        rowCount={8}
        filterCount={4}
        cellWidths={[
          "164px",
          "148px",
          "108px",
          "112px",
          "96px",
          "260px",
          "136px",
        ]}
      />
    </div>
  );
}
