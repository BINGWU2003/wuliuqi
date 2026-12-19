"use client";

import {
  useIsFetching,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import Link from "next/link";
import { parseAsInteger, parseAsStringLiteral, useQueryStates } from "nuqs";
import { useState } from "react";
import { toast } from "sonner";
import { Icons, type Icon } from "@/components/icons";
import PageContainer from "@/components/layout/page-container";
import { EnabledStatusBadge, StatusBadge } from "@/components/status-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { LoadingButton } from "@/components/ui/loading-button";
import {
  formatSyncCursor,
  XIANYU_SYNC_ENDPOINT,
} from "@/features/xianyu/constants";
import { requestJson } from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";
import { formatDisplayValue } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DetailView } from "../sync-actions";
import { alertViews, taskViews } from "../sync-navigation";
import { SyncDetailsTable } from "./sync-details-table";
import {
  overviewKey,
  useSyncOverview,
  type SyncData,
} from "./use-sync-overview";
import { XianyuSyncSettingsSheet } from "./xianyu-sync-settings-sheet";

function RefreshAlerts() {
  const queryClient = useQueryClient();
  const fetching = useIsFetching({ queryKey: ["xianyu", "details"] });
  return (
    <LoadingButton
      variant="outline"
      loading={fetching > 0}
      loadingLabel="刷新中…"
      onClick={() => {
        for (const queryKey of [
          overviewKey,
          ["xianyu", "alerts"],
          ["xianyu", "details"],
        ])
          void queryClient.invalidateQueries({ queryKey });
      }}
    >
      <Icons.refresh /> 刷新提醒
    </LoadingButton>
  );
}

function TaskActions() {
  const queryClient = useQueryClient();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const actionMutation = useMutation({
    mutationFn: (body: { action: "scan"; manual: "incremental" | "full" }) =>
      requestJson<SyncData>(XIANYU_SYNC_ENDPOINT, {
        method: "POST",
        body: JSON.stringify(body),
      }),
    onSuccess: (nextData) => {
      queryClient.setQueryData(overviewKey, nextData);
      void queryClient.invalidateQueries({ queryKey: ["xianyu"] });
      void queryClient.invalidateQueries({ queryKey: ["accounts"] });
      toast.success("已执行手动同步，任务已刷新");
    },
    onError: (err) => toast.error(errorMessage(err, "同步操作失败")),
  });

  return (
    <>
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
          同步设置
        </Button>
      </div>

      <div className="hidden flex-wrap items-center gap-2 sm:flex">
        <Button variant="outline" onClick={() => setSettingsOpen(true)}>
          <Icons.settings className="size-4" />
          同步设置
        </Button>
        <LoadingButton
          variant="outline"
          loading={
            actionMutation.isPending &&
            actionMutation.variables?.manual === "incremental"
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
            actionMutation.variables?.manual === "full"
          }
          onClick={() =>
            actionMutation.mutate({ action: "scan", manual: "full" })
          }
        >
          <Icons.checks className="size-4" />
          全量对账
        </LoadingButton>
      </div>

      <XianyuSyncSettingsSheet
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
      />
    </>
  );
}

const filters: Record<
  DetailView,
  { label: string; icon: Icon; count?: (data: SyncData) => number }
> = {
  alerts: {
    label: "待处理",
    icon: Icons.notification,
    count: (data) => data.alerts.count,
  },
  allAlerts: { label: "全部提醒", icon: Icons.list },
  queue: { label: "全部任务", icon: Icons.list },
  verifying: {
    label: "等待闲鱼确认",
    icon: Icons.clock,
    count: (data) => data.verifyingCount,
  },
  failed: {
    label: "同步失败",
    icon: Icons.warning,
    count: (data) => data.failedCount,
  },
};

export function XianyuSyncDetailsView({
  section,
}: {
  section: "tasks" | "alerts";
}) {
  const tasks = section === "tasks";
  const views = tasks ? taskViews : alertViews;
  const [{ tab }, setParams] = useQueryStates(
    {
      tab: parseAsStringLiteral<DetailView>(views).withDefault(views[0]),
      detailPage: parseAsInteger.withDefault(1),
    },
    { shallow: true },
  );
  const syncQuery = useSyncOverview();
  const data = syncQuery.data;
  const selector = (
    <div
      role="group"
      aria-label={tasks ? "同步任务筛选" : "站内提醒筛选"}
      className="bg-muted inline-flex max-w-full flex-wrap gap-1 rounded-lg p-1"
    >
      {views.map((view) => {
        const { label, icon: Icon, count } = filters[view];
        return (
          <Button
            key={view}
            type="button"
            size="sm"
            variant="ghost"
            aria-pressed={tab === view}
            className={cn(
              "text-muted-foreground h-8 gap-1 px-2 max-sm:min-h-10 max-sm:px-1.5 max-sm:text-xs",
              tab === view &&
                "bg-background text-foreground hover:bg-background shadow-sm",
            )}
            onClick={() => void setParams({ tab: view, detailPage: 1 })}
          >
            <Icon className="size-3.5" />
            {label}
            {count && data && (
              <span
                className={cn(
                  "tabular-nums",
                  view !== "verifying" && count(data) > 0 && "text-destructive",
                )}
              >
                {count(data)}
              </span>
            )}
          </Button>
        );
      })}
    </div>
  );
  return (
    <PageContainer
      className="sm:min-h-0 md:py-4 sm:[&>div:first-child]:mb-4"
      pageTitle={tasks ? "同步任务" : "站内提醒"}
      pageHeaderAction={tasks ? <TaskActions /> : <RefreshAlerts />}
    >
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        {syncQuery.isError ? (
          <Alert variant="destructive">
            <Icons.alertCircle className="size-4" />
            <AlertDescription>
              {errorMessage(syncQuery.error, "加载同步概况失败")}
            </AlertDescription>
          </Alert>
        ) : null}

        {tasks && data ? (
          <div className="bg-muted/40 border-border flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex items-center gap-1.5">
                自动同步：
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
                最近增量：{formatSyncCursor(data.cursor)}
              </span>
              <span className="text-muted-foreground">
                最近全量：{formatDisplayValue(data.fullDay)}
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

        <SyncDetailsTable
          key={tab}
          view={tab}
          viewSelector={selector}
          writeEnabled={data?.writeEnabled ?? false}
        />
      </div>
    </PageContainer>
  );
}
