"use client";

import { Button } from "@wuliuqi/ui/components/button";
import { Input } from "@wuliuqi/ui/components/input";
import { Spinner } from "@wuliuqi/ui/components/spinner";
import { toast } from "@wuliuqi/ui/components/sonner";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { login } from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (loading) {
      return;
    }

    setLoading(true);

    try {
      await login(email, password);
      router.replace(searchParams.get("redirect") || "/accounts");
      router.refresh();
    } catch (submitError) {
      toast.error(errorMessage(submitError, "登录失败"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="w-full max-w-[380px] space-y-5">
      <div className="flex flex-col items-center gap-2.5 text-center">
        <span className="grid size-10 place-items-center rounded-md border border-brand-border bg-brand font-mono text-sm font-semibold text-brand-foreground">
          567
        </span>
        <div className="space-y-1">
          <h1 className="text-xl font-medium tracking-tight text-foreground">
            五六七 Studio
          </h1>
          <p className="text-xs text-muted-foreground">
            登录运营管理工作台以管理账号、邮箱与分析数据
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-md border border-border bg-card shadow-sm">
        <div className="flex items-center gap-2 border-b border-border bg-surface-subtle/50 px-5 py-3 text-xs font-medium text-muted-foreground">
          <ShieldCheck className="size-3.5 text-brand-accent" />
          <span>管理员身份验证</span>
        </div>
        <div className="p-5">
          <form className="space-y-3.5" onSubmit={handleSubmit}>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-foreground">
                管理员邮箱
              </span>
              <Input
                autoComplete="email"
                className="h-9 bg-background font-mono text-xs"
                disabled={loading}
                inputMode="email"
                placeholder="admin@example.com"
                required
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-foreground">密码</span>
              <Input
                autoComplete="current-password"
                className="h-9 bg-background text-xs"
                disabled={loading}
                placeholder="输入登录密码"
                required
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
            <Button
              className="mt-1 h-9 w-full text-xs font-medium"
              disabled={loading}
              type="submit"
              variant="brand"
            >
              {loading ? (
                <Spinner className="size-3.5" />
              ) : (
                <ArrowRight className="size-3.5" />
              )}
              {loading ? "正在验证..." : "进入工作台"}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
