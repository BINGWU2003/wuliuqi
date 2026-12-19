"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { Icons, type Icon } from "@/components/icons";
import PageContainer from "@/components/layout/page-container";
import { StatusBadge, type StatusTone } from "@/components/status-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { errorMessage } from "@/lib/feedback";
import { legacySyncHref, syncDetailHrefs } from "../sync-navigation";
import { useSyncOverview } from "./use-sync-overview";
import { XianyuAttemptLogTab } from "./xianyu-attempt-log-tab";

export function XianyuSyncView() {
  const router = useRouter();
  const search = useSearchParams().toString();
  useEffect(() => {
    const redirectLegacyView = () => {
      const href = legacySyncHref(search, window.location.hash);
      if (href) router.replace(href);
    };
    redirectLegacyView();
    window.addEventListener("hashchange", redirectLegacyView);
    return () => window.removeEventListener("hashchange", redirectLegacyView);
  }, [router, search]);

  const syncQuery = useSyncOverview();
  const data = syncQuery.data;
  const alertsCount = data?.alerts.count ?? 0;
  const verifyingCount = data?.verifyingCount ?? 0;
  const errorsCount = data?.failedCount ?? 0;
  const queuedCount = data?.queued ?? 0;

  const kpiCards: Array<{
    tab: "alerts" | "verifying" | "failed";
    title: string;
    value: number;
    badge: string;
    tone: StatusTone;
    footer: string;
    icon: Icon;
  }> = [
    {
      tab: "alerts",
      title: "待处理提醒",
      value: alertsCount,
      badge: alertsCount > 0 ? "需处理" : "正常",
      tone: alertsCount > 0 ? "danger" : "success",
      footer: "待补成交价、售罄待核实、已成交仍在售等提醒",
      icon: Icons.notification,
    },
    {
      tab: "verifying",
      title: "等待闲鱼确认",
      value: verifyingCount,
      badge: verifyingCount > 0 ? "确认中" : "无待确认",
      tone: verifyingCount > 0 ? "info" : "success",
      footer: "上架、下架或改价后，等待确认操作生效的商品数",
      icon: Icons.clock,
    },
    {
      tab: "failed",
      title: "同步失败",
      value: errorsCount,
      badge: errorsCount > 0 ? "可重试" : "无异常",
      tone: errorsCount > 0 ? "warning" : "success",
      footer: `失败后可手动重试 · 等待执行 ${queuedCount} 项`,
      icon: Icons.warning,
    },
  ];

  return (
    <PageContainer
      className="sm:min-h-0 md:py-4 sm:[&>div:first-child]:mb-4"
      pageTitle="同步日志"
      pageHeaderAction={
        <Link
          href={syncDetailHrefs.queue}
          className={buttonVariants({ variant: "outline" })}
        >
          <Icons.refresh /> 同步任务
        </Link>
      }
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

        <div className="grid shrink-0 grid-cols-3 gap-2 sm:gap-3">
          {kpiCards.map(
            ({ tab, title, value, badge, icon: IconComp, footer, tone }) => (
              <Link
                key={tab}
                href={syncDetailHrefs[tab]}
                title={footer}
                className="bg-card hover:bg-muted/60 focus-visible:ring-ring flex min-w-0 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border px-1 py-3 text-left transition-colors outline-none focus-visible:ring-2 sm:flex-row sm:justify-start sm:gap-2 sm:px-3"
              >
                <IconComp
                  className="text-muted-foreground hidden size-4 sm:block"
                  aria-hidden
                />
                <span className="text-xs font-medium sm:text-sm">{title}</span>
                {data ? (
                  <>
                    <span className="text-xl font-semibold tabular-nums sm:ml-auto">
                      {value}
                    </span>
                    <StatusBadge className="hidden xl:inline-flex" tone={tone}>
                      {badge}
                    </StatusBadge>
                  </>
                ) : (
                  <Skeleton className="h-7 w-8 sm:ml-auto" />
                )}
              </Link>
            ),
          )}
        </div>

        <XianyuAttemptLogTab />
      </div>
    </PageContainer>
  );
}

export function XianyuSyncSkeleton() {
  return (
    <div
      role="status"
      aria-label="同步日志加载中"
      className="flex min-h-0 flex-1 flex-col gap-3"
    >
      <div className="grid grid-cols-3 gap-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-14 rounded-xl" />
        ))}
      </div>

      <Skeleton className="h-8 w-full rounded-lg" />
      <Skeleton className="w-full flex-1 rounded-lg" />
    </div>
  );
}
