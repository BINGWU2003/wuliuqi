"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Icons } from "@/components/icons";
import { buttonVariants } from "@/components/ui/button";
import { requestJson } from "@/lib/client-api";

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
  const { data } = useXianyuAlerts();
  const count = data?.count ?? 0;
  return (
    <Link
      href="/dashboard/xianyu/alerts"
      aria-label={count ? `站内提醒，${count} 条待处理` : "站内提醒"}
      title="查看站内提醒"
      className={buttonVariants({
        variant: "ghost",
        size: "icon",
        className: "text-muted-foreground hover:text-foreground relative",
      })}
    >
      <Icons.notification />
      {count > 0 && (
        <span className="bg-destructive text-destructive-foreground absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold tabular-nums">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}
