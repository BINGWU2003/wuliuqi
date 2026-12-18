"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Icons } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { requestJson } from "@/lib/client-api";
import { cn } from "@/lib/utils";

export function useXianyuAlerts() {
  return useQuery({
    queryKey: ["xianyu", "alerts"],
    queryFn: () =>
      requestJson<{ count: number }>("/api/xianyu/operations?alerts=1"),
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    retry: false,
  });
}

export function XianyuAlertsBell() {
  const { data, isFetching, refetch } = useXianyuAlerts();
  const alertCount = data?.count ?? 0;

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            aria-label={
              alertCount > 0
                ? `闲鱼告警，${alertCount} 条待处理`
                : "闲鱼告警通知"
            }
            className="text-muted-foreground hover:text-foreground relative"
          />
        }
      >
        <Icons.notification />
        {alertCount > 0 ? (
          <span className="bg-destructive text-destructive-foreground absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold tabular-nums">
            {alertCount > 99 ? "99+" : alertCount}
          </span>
        ) : null}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold">闲鱼告警</span>
            {alertCount > 0 ? (
              <Badge
                variant="destructive"
                className="h-5 px-1.5 text-xs tabular-nums"
              >
                {alertCount}
              </Badge>
            ) : null}
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="刷新告警"
            disabled={isFetching}
            onClick={() => void refetch()}
          >
            <Icons.refresh
              className={cn("size-3.5", isFetching && "animate-spin")}
            />
          </Button>
        </div>
        <Separator />
        <div className="p-4">
          {alertCount > 0 ? (
            <div className="space-y-3">
              <div className="bg-destructive/10 text-destructive flex items-start gap-2.5 rounded-lg p-3 text-sm">
                <Icons.warning className="mt-0.5 size-4 shrink-0" />
                <p className="leading-5">
                  当前有 <strong className="tabular-nums">{alertCount}</strong>{" "}
                  条闲鱼运营异常或映射待核对，请及时处理。
                </p>
              </div>
              <div className="flex flex-col gap-2">
                <Link
                  href="/dashboard/xianyu"
                  className={cn(
                    buttonVariants({ size: "sm" }),
                    "w-full justify-between",
                  )}
                >
                  <span>前往闲鱼商品管理</span>
                  <Icons.arrowRight className="size-4" />
                </Link>
                <Link
                  href="/dashboard/xianyu/sync"
                  className={cn(
                    buttonVariants({ variant: "outline", size: "sm" }),
                    "w-full justify-between",
                  )}
                >
                  <span>查看闲鱼同步状态</span>
                  <Icons.arrowRight className="size-4" />
                </Link>
              </div>
            </div>
          ) : (
            <Empty className="border-0 py-4">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Icons.circleCheck />
                </EmptyMedia>
                <EmptyTitle>暂无待处理告警</EmptyTitle>
                <EmptyDescription>
                  闲鱼同步与商品映射运行正常。
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
