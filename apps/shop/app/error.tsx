"use client";

import { Button } from "@wuliuqi/ui/components/button";
import Link from "next/link";
import { Container } from "@/components/ui/container";

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <Container className="flex flex-1 flex-col items-center justify-center py-24 text-center">
      <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
        Error
      </p>
      <h1 className="mt-2 text-2xl font-medium tracking-tight sm:text-3xl">
        页面加载遇到一点问题
      </h1>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">
        网络波动或服务暂时繁忙，你可以点击重试或返回首页继续浏览。
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Button className="h-10 rounded-lg px-5" type="button" onClick={reset}>
          重新加载
        </Button>
        <Link
          className="inline-flex h-10 items-center rounded-lg border border-border px-5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          href="/"
        >
          返回首页
        </Link>
      </div>
    </Container>
  );
}
