"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Icons } from "@/components/icons";
import PageContainer from "@/components/layout/page-container";
import { StatusBadge } from "@/components/status-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { LoadingButton } from "@/components/ui/loading-button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  fetchLocalShops,
  refreshShops,
  triggerManualSync,
} from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { XianyuSyncSettingsSheet } from "./xianyu-sync-settings-sheet";

export function XianyuShopsView() {
  const queryClient = useQueryClient();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const shopsQuery = useQuery({
    queryKey: ["xianyu", "shops"],
    queryFn: fetchLocalShops,
  });

  const refreshMutation = useMutation({
    mutationFn: refreshShops,
    onSuccess: (res) => {
      queryClient.setQueryData(["xianyu", "shops"], res);
      void queryClient.invalidateQueries({ queryKey: ["xianyu", "options"] });
      toast.success(`已刷新 ${res.shops.length} 家授权闲鱼店铺`);
    },
    onError: (err) => toast.error(errorMessage(err, "刷新店铺授权失败")),
  });

  const fullSyncMutation = useMutation({
    mutationFn: () => triggerManualSync("full"),
    onSuccess: () => {
      toast.success("已触发全量商品同步，请前往商品管理或同步日志查看");
      void queryClient.invalidateQueries({ queryKey: ["accounts"] });
      void queryClient.invalidateQueries({ queryKey: ["xianyu"] });
    },
    onError: (err) => toast.error(errorMessage(err, "全量同步失败")),
  });

  const shops = shopsQuery.data?.shops ?? [];

  return (
    <PageContainer
      pageTitle="店铺管理"
      pageDescription="管理已授权的闲鱼店铺及其商品发布模板。"
      pageHeaderAction={
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => setSettingsOpen(true)}>
            <Icons.settings className="size-4" />
            同步策略
          </Button>
          <LoadingButton
            variant="outline"
            loading={fullSyncMutation.isPending}
            loadingLabel="同步中…"
            onClick={() => fullSyncMutation.mutate()}
          >
            <Icons.checks className="size-4" />
            全量拉取商品
          </LoadingButton>
          <LoadingButton
            loading={refreshMutation.isPending}
            loadingLabel="刷新中…"
            onClick={() => refreshMutation.mutate()}
          >
            <Icons.refresh className="size-4" />
            刷新授权店铺
          </LoadingButton>
        </div>
      }
    >
      <div className="space-y-4">
        {shopsQuery.isError ? (
          <Alert variant="destructive">
            <Icons.alertCircle className="size-4" />
            <AlertDescription>
              {errorMessage(shopsQuery.error, "加载店铺列表失败")}
            </AlertDescription>
          </Alert>
        ) : null}

        {shopsQuery.isLoading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Card key={i} className="shadow-none">
                <CardHeader>
                  <Skeleton className="h-5 w-36" />
                  <Skeleton className="h-3.5 w-24" />
                </CardHeader>
                <CardContent className="space-y-2">
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-8 w-full" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : shops.length === 0 ? (
          <Empty className="border py-14">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Icons.store />
              </EmptyMedia>
              <EmptyTitle>尚未拉取闲鱼授权店铺</EmptyTitle>
              <EmptyDescription>
                点击「刷新授权店铺」从闲管家开放平台同步当前已授权的闲鱼店铺列表。
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <LoadingButton
                loading={refreshMutation.isPending}
                onClick={() => refreshMutation.mutate()}
              >
                <Icons.refresh className="size-4" />
                立即刷新授权店铺
              </LoadingButton>
            </EmptyContent>
          </Empty>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {shops.map((shop) => (
              <Card key={shop.id} className="shadow-none">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <CardTitle className="truncate text-base">
                        {shop.name}
                      </CardTitle>
                      <CardDescription className="mt-0.5 font-mono text-xs">
                        @{shop.username} · 授权 {shop.id}
                      </CardDescription>
                    </div>
                    <StatusBadge tone={shop.valid ? "success" : "danger"}>
                      {shop.valid ? "授权有效" : "授权失效"}
                    </StatusBadge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4 text-xs">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="border-border rounded-lg border p-2.5">
                      <div className="text-muted-foreground">已同步商品</div>
                      <div className="mt-1 font-mono text-base font-semibold tabular-nums">
                        {shop.productCount}
                      </div>
                    </div>
                    <div className="border-border rounded-lg border p-2.5">
                      <div className="text-muted-foreground">发布模板</div>
                      <div className="mt-1 font-mono text-xs font-medium">
                        {shop.templates.find((t) => t.isDefault)?.name ??
                          "未配置"}
                      </div>
                    </div>
                  </div>

                  <div className="text-muted-foreground">
                    订购{shop.subscribed ? "有效" : "失效"} · 授权到期{" "}
                    {shop.expires
                      ? formatDate(new Date(shop.expires * 1000).toISOString())
                      : "待核对"}
                    <br />
                    订购到期{" "}
                    {shop.subscribedUntil
                      ? formatDate(
                          new Date(shop.subscribedUntil * 1000).toISOString(),
                        )
                      : "待核对"}{" "}
                    · 保证金
                    {shop.deposit == null
                      ? "待核对"
                      : shop.deposit
                        ? "充足"
                        : "不足"}
                    <br />
                    准入类型 {shop.business || "—"} · 服务{" "}
                    {shop.services || "—"} ·{" "}
                    {shop.trial ? "试用" : shop.pro ? "专业版" : "普通版"}
                    <br />
                    最近更新 {formatDate(shop.updatedAt)}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Link
                      href={`/dashboard/accounts?shopId=${shop.id}`}
                      className={cn(
                        buttonVariants({ variant: "outline", size: "sm" }),
                        "flex-1",
                      )}
                    >
                      查看本店商品
                    </Link>
                    <Link
                      className={buttonVariants({
                        size: "sm",
                        variant: "secondary",
                      })}
                      href={`/dashboard/xianyu/templates?shopId=${shop.id}`}
                    >
                      商品模板
                    </Link>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      <XianyuSyncSettingsSheet
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
      />
    </PageContainer>
  );
}
