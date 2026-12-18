"use client";

import Link from "next/link";
import { GoBackButton } from "@/components/go-back-button";
import { Icons } from "@/components/icons";
import { StatusPage } from "@/components/status-page";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const dashboardLink = (
  <Link href="/dashboard/accounts" className={cn(buttonVariants())}>
    返回工作台
  </Link>
);

export function NotFoundState({
  title = "页面不存在",
  description = "您访问的页面不存在或已被移动，请检查链接地址或返回工作台。",
  className,
}: {
  title?: string;
  description?: string;
  className?: string;
}) {
  return (
    <StatusPage
      className={className}
      code="404"
      title={title}
      description={description}
      actions={
        <>
          <GoBackButton />
          {dashboardLink}
        </>
      }
    />
  );
}

export function ErrorState({
  digest,
  onRetry,
  retrying = false,
  className,
}: {
  digest?: string;
  onRetry?: () => void;
  retrying?: boolean;
  className?: string;
}) {
  return (
    <StatusPage
      className={className}
      code="500"
      title="页面加载出错"
      description="发生未知异常导致页面未能正常加载，请重试或返回工作台。"
      actions={
        <>
          {onRetry && (
            <Button onClick={onRetry} disabled={retrying}>
              {retrying && <Icons.spinner className="animate-spin" />}
              {retrying ? "重试中…" : "重新加载"}
            </Button>
          )}
          <Link
            href="/dashboard/accounts"
            className={cn(buttonVariants({ variant: "outline" }))}
          >
            返回工作台
          </Link>
        </>
      }
      footer={
        digest && (
          <p className="text-muted-foreground text-xs">
            错误编号：<span className="font-mono">{digest}</span>
          </p>
        )
      }
    />
  );
}

export function ForbiddenState({ className }: { className?: string }) {
  return (
    <StatusPage
      className={className}
      code="403"
      title="无权访问"
      description="您没有权限查看此页面，请联系管理员确认账号权限。"
      actions={
        <>
          <GoBackButton />
          {dashboardLink}
        </>
      }
    />
  );
}
