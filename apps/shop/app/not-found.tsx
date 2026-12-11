import Link from "next/link";
import { Container } from "@/components/ui/container";

export default function NotFound() {
  return (
    <Container className="flex flex-1 flex-col items-center justify-center py-24 text-center">
      <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
        404
      </p>
      <h1 className="mt-2 text-2xl font-medium tracking-tight sm:text-3xl">
        页面不存在或账号已下架
      </h1>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">
        你访问的页面未找到，可以返回首页或直接浏览全部在售账号。
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Link
          className="inline-flex h-10 items-center rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
          href="/"
        >
          返回首页
        </Link>
        <Link
          className="inline-flex h-10 items-center rounded-lg border border-border px-5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          href="/collections/all"
        >
          浏览全部账号
        </Link>
      </div>
    </Container>
  );
}
