import { ArrowLeft, Compass } from "lucide-react";
import Link from "next/link";
import {
  ScrapsBadge,
  scrapsButtonClassName,
} from "@/components/scraps-ui";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-md py-10">
      <div className="scraps-panel flex w-full flex-col items-center gap-4 rounded-md p-8 text-center">
        <ScrapsBadge mono tone="danger">
          HTTP 404
        </ScrapsBadge>
        <div className="space-y-1.5">
          <h1 className="text-lg font-bold text-foreground">页面不存在</h1>
          <p className="text-xs leading-5 text-muted-foreground">
            你访问的页面可能已移动或链接有误，可以返回首页继续浏览在售账号。
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Link
            className={scrapsButtonClassName({
              size: "sm",
              variant: "primary",
            })}
            href="/"
          >
            <ArrowLeft size={14} />
            回到首页
          </Link>
          <Link
            className={scrapsButtonClassName({
              size: "sm",
              variant: "secondary",
            })}
            href="/account-section"
          >
            <Compass size={14} />
            账号专区
          </Link>
        </div>
      </div>
    </main>
  );
}
