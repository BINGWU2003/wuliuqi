import { Button } from "@wuliuqi/ui/components/button";
import { Card, CardContent } from "@wuliuqi/ui/components/card";
import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto w-full max-w-md px-4 py-16">
      <Card className="rounded-2xl border-border bg-card shadow-xs">
        <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
          <div className="font-mono text-4xl font-black text-primary">404</div>
          <h1 className="text-xl font-extrabold">页面不存在</h1>
          <p className="text-xs text-muted-foreground">
            该账号可能已下架，或访问路径有误。
          </p>
          <Button
            asChild
            className="h-10 rounded-xl bg-primary px-6 font-extrabold text-primary-foreground hover:bg-primary/90 dark:bg-primary dark:text-primary-foreground dark:hover:bg-primary/90"
          >
            <Link href="/">回到账号市场首页</Link>
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
