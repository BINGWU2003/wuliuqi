"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { syncDashboard } from "@wuliuqi/domain";
import Link from "next/link";
import { parseAsString, useQueryStates } from "nuqs";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Icons, type Icon } from "@/components/icons";
import PageContainer from "@/components/layout/page-container";
import {
  EnabledStatusBadge,
  StatusBadge,
  SyncResultBadge,
  type StatusTone,
} from "@/components/status-badge";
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { LoadingButton } from "@/components/ui/loading-button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  syncResultLabel,
  XIANYU_SYNC_ENDPOINT,
} from "@/features/xianyu/constants";
import { requestJson } from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";
import { cn } from "@/lib/utils";
import { XianyuAttemptLogTab } from "./xianyu-attempt-log-tab";
import { XianyuSyncSettingsSheet } from "./xianyu-sync-settings-sheet";

type SyncData = Awaited<ReturnType<typeof syncDashboard>>;
type SyncTab = "logs" | "alerts" | "queue";

const VALID_TABS = new Set<SyncTab>(["logs", "alerts", "queue"]);

export function XianyuSyncView() {
  const queryClient = useQueryClient();
  const [params, setParams] = useQueryStates(
    {
      tab: parseAsString.withDefault("logs"),
    },
    { shallow: true },
  );

  const [settingsOpen, setSettingsOpen] = useState(false);

  const activeTab: SyncTab = VALID_TABS.has(params.tab as SyncTab)
    ? (params.tab as SyncTab)
    : "logs";

  useEffect(() => {
    const syncHash = () => {
      if (window.location.hash === "#alerts") {
        void setParams({ tab: "alerts" });
      } else if (window.location.hash === "#queue") {
        void setParams({ tab: "queue" });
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

  const actionMutation = useMutation({
    mutationFn: (body: object) =>
      requestJson<SyncData>(XIANYU_SYNC_ENDPOINT, {
        method: "POST",
        body: JSON.stringify(body),
      }),
    onSuccess: (nextData, variables) => {
      queryClient.setQueryData(["xianyu", "sync"], nextData);
      void queryClient.invalidateQueries({ queryKey: ["xianyu"] });
      void queryClient.invalidateQueries({ queryKey: ["accounts"] });
      const action = (variables as { action?: string }).action;
      if (action === "ack") {
        toast.success("已标记告警为已知悉");
      } else if (action === "scan") {
        toast.success("手动同步已执行，日志已刷新");
      } else {
        toast.success("已重新入队重试");
      }
    },
    onError: (err) => toast.error(errorMessage(err, "同步操作失败")),
  });

  const data = syncQuery.data;
  const alertsCount = data?.alerts.count ?? 0;
  const verifyingCount = data?.verifyingCount ?? 0;
  const errorsCount = data?.errors.length ?? 0;
  const queuedCount = data?.queued ?? 0;

  const kpiCards: Array<{
    tab: SyncTab;
    title: string;
    value: number;
    badge: string;
    tone: StatusTone;
    footer: string;
    icon: Icon;
  }> = [
    {
      tab: "alerts",
      title: "未读告警",
      value: alertsCount,
      badge: alertsCount > 0 ? "需处理" : "正常",
      tone: alertsCount > 0 ? "danger" : "success",
      footer: "含售出补成交价、售罄、已售未下架告警",
      icon: Icons.notification,
    },
    {
      tab: "logs",
      title: "异步确认中",
      value: verifyingCount,
      badge: verifyingCount > 0 ? "回查中" : "已对齐",
      tone: verifyingCount > 0 ? "info" : "success",
      footer: "后台直写闲鱼后等待远端生效的商品数",
      icon: Icons.clock,
    },
    {
      tab: "queue",
      title: "失败任务",
      value: errorsCount,
      badge: errorsCount > 0 ? "可重试" : "无异常",
      tone: errorsCount > 0 ? "warning" : "success",
      footer: `待执行队列 ${queuedCount} 项`,
      icon: Icons.warning,
    },
  ];

  return (
    <PageContainer
      pageTitle="同步日志与告警"
      pageDescription="查看双向同步明细、处理站内异常告警，以及管理定时增量/全量同步与 Webhook 推送策略。"
      pageHeaderAction={
        <>
          {/* Mobile Header Actions: 1 clean row */}
          <div className="flex w-full items-center gap-2 sm:hidden">
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <LoadingButton
                    className="flex-1"
                    loading={actionMutation.isPending}
                    loadingLabel="同步中…"
                  />
                }
              >
                <Icons.refresh className="size-4" />
                触发同步
                <Icons.chevronDown className="size-3.5" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-56">
                <DropdownMenuItem
                  className="items-start py-2"
                  onClick={() =>
                    actionMutation.mutate({
                      action: "scan",
                      manual: "incremental",
                    })
                  }
                >
                  <Icons.refresh className="mt-0.5 size-4 shrink-0" />
                  <div className="space-y-0.5">
                    <div className="font-medium">增量同步</div>
                    <div className="text-muted-foreground text-xs">
                      仅拉取最近变动的商品
                    </div>
                  </div>
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="items-start py-2"
                  onClick={() =>
                    actionMutation.mutate({ action: "scan", manual: "full" })
                  }
                >
                  <Icons.checks className="mt-0.5 size-4 shrink-0" />
                  <div className="space-y-0.5">
                    <div className="font-medium">全量对账</div>
                    <div className="text-muted-foreground text-xs">
                      拉取全店并回查超 6 个月商品
                    </div>
                  </div>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <Button
              variant="outline"
              className="shrink-0"
              onClick={() => setSettingsOpen(true)}
            >
              <Icons.settings className="size-4" />
              同步策略
            </Button>
          </div>

          {/* Desktop Header Actions */}
          <div className="hidden flex-wrap items-center gap-2 sm:flex">
            <Button variant="outline" onClick={() => setSettingsOpen(true)}>
              <Icons.settings className="size-4" />
              同步策略
            </Button>
            <LoadingButton
              variant="outline"
              loading={
                actionMutation.isPending &&
                (actionMutation.variables as { manual?: string })?.manual ===
                  "incremental"
              }
              onClick={() =>
                actionMutation.mutate({ action: "scan", manual: "incremental" })
              }
            >
              <Icons.refresh className="size-4" />
              增量同步
            </LoadingButton>
            <LoadingButton
              loading={
                actionMutation.isPending &&
                (actionMutation.variables as { manual?: string })?.manual ===
                  "full"
              }
              onClick={() =>
                actionMutation.mutate({ action: "scan", manual: "full" })
              }
            >
              <Icons.checks className="size-4" />
              全量对账
            </LoadingButton>
          </div>
        </>
      }
    >
      <div className="flex flex-1 flex-col gap-5">
        {syncQuery.isError ? (
          <Alert variant="destructive">
            <Icons.alertCircle className="size-4" />
            <AlertDescription>
              {errorMessage(syncQuery.error, "加载同步概况失败")}
            </AlertDescription>
          </Alert>
        ) : null}

        {/* KPI Cards */}
        <div className="grid gap-4 sm:grid-cols-3">
          {syncQuery.isLoading && !data
            ? Array.from({ length: 3 }).map((_, i) => (
                <Card key={i} className="shadow-none">
                  <CardHeader>
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-8 w-16" />
                  </CardHeader>
                </Card>
              ))
            : kpiCards.map((card) => {
                const IconComp = card.icon;
                return (
                  <Card
                    key={card.title}
                    className={cn(
                      "cursor-pointer shadow-none transition-colors hover:border-primary/40",
                      activeTab === card.tab && "border-primary/60",
                    )}
                    onClick={() => void setParams({ tab: card.tab })}
                  >
                    <CardHeader className="pb-2">
                      <CardDescription className="flex items-center gap-1.5">
                        <IconComp className="size-4" />
                        {card.title}
                      </CardDescription>
                      <CardTitle className="font-mono text-2xl tabular-nums">
                        {card.value}
                      </CardTitle>
                      <CardAction>
                        <StatusBadge tone={card.tone}>{card.badge}</StatusBadge>
                      </CardAction>
                    </CardHeader>
                    <CardFooter className="text-muted-foreground text-xs">
                      {card.footer}
                    </CardFooter>
                  </Card>
                );
              })}
        </div>

        {/* Status Bar */}
        {data ? (
          <div className="bg-muted/40 border-border flex flex-wrap items-center justify-between gap-2 rounded-lg border px-4 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex items-center gap-1.5">
                自动定时同步：
                <EnabledStatusBadge
                  enabled={data.options.enabled}
                  enabledLabel="已开启"
                  disabledLabel="已暂停"
                />
              </span>
              <span className="flex items-center gap-1.5">
                闲鱼写入权限：
                <StatusBadge tone={data.writeEnabled ? "success" : "warning"}>
                  {data.writeEnabled ? "已开启" : "只读模式"}
                </StatusBadge>
              </span>
              <span className="text-muted-foreground">
                最近增量：
                {data.cursor
                  ? new Date(data.cursor * 1000).toLocaleString()
                  : "暂无"}
              </span>
              <span className="text-muted-foreground">
                最近全量：{data.fullDay || "暂无"}
              </span>
            </div>
            <Link
              href="/dashboard/xianyu/shops"
              className="text-primary underline underline-offset-2"
            >
              管理授权店铺 →
            </Link>
          </div>
        ) : null}

        {/* View Content */}
        <div className="flex flex-1 flex-col gap-4">
          {(() => {
            const viewSelector = (
              <Select
                items={[
                  { value: "logs", label: "双向同步日志" },
                  {
                    value: "alerts",
                    label:
                      alertsCount > 0
                        ? `站内告警 (${alertsCount})`
                        : "站内告警",
                  },
                  {
                    value: "queue",
                    label:
                      errorsCount > 0
                        ? `任务与失败重试 (${errorsCount})`
                        : "任务与失败重试",
                  },
                ]}
                value={activeTab}
                onValueChange={(value) =>
                  void setParams({ tab: value ?? "logs" })
                }
              >
                <SelectTrigger className="w-full shrink-0 sm:w-44">
                  <SelectValue placeholder="切换视图" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="logs">双向同步日志</SelectItem>
                  <SelectItem value="alerts">
                    {alertsCount > 0 ? `站内告警 (${alertsCount})` : "站内告警"}
                  </SelectItem>
                  <SelectItem value="queue">
                    {errorsCount > 0
                      ? `任务与失败重试 (${errorsCount})`
                      : "任务与失败重试"}
                  </SelectItem>
                </SelectContent>
              </Select>
            );

            if (activeTab === "logs") {
              return (
                <div className="flex flex-1 flex-col">
                  <XianyuAttemptLogTab
                    viewSelector={viewSelector}
                    onSwitchTab={(target) => void setParams({ tab: target })}
                  />
                </div>
              );
            }

            return (
              <>
                <div className="flex items-center gap-2">{viewSelector}</div>
                {activeTab === "alerts" ? (
                  <div className="space-y-3">
                    {!data || data.alerts.list.length === 0 ? (
                      <Empty className="border py-12">
                        <EmptyHeader>
                          <EmptyMedia variant="icon">
                            <Icons.circleCheck />
                          </EmptyMedia>
                          <EmptyTitle>当前无待处理告警</EmptyTitle>
                          <EmptyDescription>
                            所有商品同步状态正常，无待补成交价或异常停卖记录。
                          </EmptyDescription>
                        </EmptyHeader>
                      </Empty>
                    ) : (
                      data.alerts.list.map((alert) => (
                        <Card key={alert.key} className="py-0 shadow-none">
                          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <StatusBadge
                                  tone={
                                    alert.key.startsWith("urgent/")
                                      ? "danger"
                                      : alert.acknowledgedBy
                                        ? "neutral"
                                        : "warning"
                                  }
                                >
                                  {alert.key.startsWith("urgent/")
                                    ? "高优先级"
                                    : alert.acknowledgedBy
                                      ? "已知悉"
                                      : "未读"}
                                </StatusBadge>
                                <span className="text-sm font-medium">
                                  {alert.message}
                                </span>
                              </div>
                              <div className="text-muted-foreground font-mono text-xs">
                                {alert.productId
                                  ? `管家 #${alert.productId} · `
                                  : ""}
                                {new Date(alert.updatedAt).toLocaleString()}
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              {alert.localId ? (
                                <Link
                                  href={`/dashboard/accounts?keyword=${alert.productId ?? ""}`}
                                  className={cn(
                                    buttonVariants({
                                      variant: "outline",
                                      size: "sm",
                                    }),
                                  )}
                                >
                                  去处理商品
                                </Link>
                              ) : null}
                              {!alert.acknowledgedBy &&
                              !alert.key.startsWith("urgent/") ? (
                                <LoadingButton
                                  size="sm"
                                  variant="secondary"
                                  loading={actionMutation.isPending}
                                  onClick={() =>
                                    actionMutation.mutate({
                                      action: "ack",
                                      key: alert.key,
                                      version: new Date(
                                        alert.updatedAt,
                                      ).toISOString(),
                                    })
                                  }
                                >
                                  已知悉
                                </LoadingButton>
                              ) : null}
                            </div>
                          </CardContent>
                        </Card>
                      ))
                    )}
                  </div>
                ) : null}

                {activeTab === "queue" ? (
                  <div className="space-y-3">
                    {!data || data.history.length === 0 ? (
                      <Empty className="border py-12">
                        <EmptyHeader>
                          <EmptyMedia variant="icon">
                            <Icons.history />
                          </EmptyMedia>
                          <EmptyTitle>暂无同步任务记录</EmptyTitle>
                          <EmptyDescription>
                            发起手动同步或收到闲鱼推送后，任务调度明细会显示在此处。
                          </EmptyDescription>
                        </EmptyHeader>
                      </Empty>
                    ) : (
                      data.history.map((task) => (
                        <Card key={task.id} className="py-0 shadow-none">
                          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <Badge variant="outline">
                                  {syncResultLabel(task.source)}
                                </Badge>
                                <SyncResultBadge result={task.state} />
                                <span className="font-mono font-medium">
                                  {task.productId
                                    ? `商品 #${task.productId}`
                                    : "列表扫描"}
                                </span>
                                <span className="text-muted-foreground">
                                  尝试 {task.attempts} 次 ·{" "}
                                  {new Date(task.updatedAt).toLocaleString()}
                                </span>
                              </div>
                              {task.message ? (
                                <p className="text-muted-foreground">
                                  {task.message}
                                </p>
                              ) : null}
                            </div>
                            {task.state === "failed" ? (
                              <LoadingButton
                                size="sm"
                                variant="outline"
                                loading={actionMutation.isPending}
                                onClick={() =>
                                  actionMutation.mutate({
                                    action: "retry",
                                    id: task.id,
                                  })
                                }
                              >
                                重新入队
                              </LoadingButton>
                            ) : null}
                          </CardContent>
                        </Card>
                      ))
                    )}
                  </div>
                ) : null}
              </>
            );
          })()}
        </div>
      </div>

      <XianyuSyncSettingsSheet
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
      />
    </PageContainer>
  );
}

export function XianyuSyncSkeleton() {
  return (
    <div role="status" aria-label="同步日志加载中" className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Card key={i} className="shadow-none">
            <CardHeader>
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-8 w-16" />
            </CardHeader>
          </Card>
        ))}
      </div>
      <Skeleton className="h-12 w-full rounded-lg" />
      <Skeleton className="h-64 w-full rounded-lg" />
    </div>
  );
}
