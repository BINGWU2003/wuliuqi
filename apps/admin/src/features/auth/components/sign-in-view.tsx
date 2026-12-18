"use client";

import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { z } from "zod";
import { Icons } from "@/components/icons";
import { ThemeModeToggle } from "@/components/themes/theme-mode-toggle";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { FieldGroup } from "@/components/ui/field";
import { login } from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";
import { useAppForm } from "@/lib/form";

const CURRENT_YEAR = new Date().getFullYear();

const signInSchema = z.object({
  email: z.email("请输入有效的邮箱地址"),
  password: z.string().min(1, "请输入密码"),
});

export function SignInView() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const form = useAppForm({
    defaultValues: {
      email: "",
      password: "",
    },
    validators: {
      onSubmit: signInSchema,
    },
    onSubmit: async ({ value }) => {
      try {
        await login(value.email, value.password);
        const rawRedirect =
          searchParams.get("redirect") || "/dashboard/accounts";
        const target = new URL(rawRedirect, location.origin);
        const nextUrl =
          target.origin === location.origin && !target.pathname.startsWith("//")
            ? target.pathname + target.search
            : "/dashboard/accounts";
        router.replace(nextUrl);
        router.refresh();
      } catch (submitError) {
        toast.error(errorMessage(submitError, "登录失败，请检查账号和密码"));
      }
    },
  });

  return (
    <div className="relative grid min-h-dvh lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-zinc-950 p-10 text-zinc-50 lg:flex">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(255,255,255,0.12),transparent_45%),radial-gradient(circle_at_bottom_right,rgba(255,255,255,0.08),transparent_45%)]"
        />
        <div className="relative z-10 flex items-center gap-3">
          <Image
            src="/icon.svg"
            alt="五六七管理端"
            width={36}
            height={36}
            priority
            unoptimized
            className="size-9 shrink-0 rounded-lg ring-1 ring-white/15"
          />
          <div>
            <div className="text-base font-semibold tracking-tight">
              五六七管理端
            </div>
            <div className="text-xs text-zinc-400">运营控制台</div>
          </div>
        </div>

        <div className="relative z-10 max-w-md space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs text-zinc-300">
            <Icons.shield className="size-3.5" />
            内部运营与数据中心
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-balance">
            统一管理账号库存、闲鱼渠道、邮箱资产与开放平台。
          </h1>
          <p className="text-sm leading-6 text-zinc-400">
            支持多套主题、快捷命令面板与实时同步状态追踪，让日常运营更高效清晰。
          </p>
        </div>

        <div className="relative z-10 text-xs text-zinc-500">
          © {CURRENT_YEAR} 五六七管理端 · 仅限授权管理员登录
        </div>
      </div>

      <div className="bg-background relative flex items-center justify-center p-6 sm:p-10">
        <div className="absolute top-4 right-4">
          <ThemeModeToggle />
        </div>

        <div className="w-full max-w-sm space-y-6">
          <div className="flex items-center gap-2.5 lg:hidden">
            <Image
              src="/icon.svg"
              alt="五六七管理端"
              width={36}
              height={36}
              priority
              unoptimized
              className="size-9 shrink-0 rounded-lg"
            />
            <div>
              <div className="text-base font-semibold">五六七管理端</div>
              <div className="text-muted-foreground text-xs">运营控制台</div>
            </div>
          </div>

          <Card className="shadow-sm">
            <CardHeader>
              <CardTitle className="text-xl">管理员登录</CardTitle>
              <CardDescription>
                使用管理员邮箱与密码登录五六七管理端
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void form.handleSubmit();
                }}
              >
                <FieldGroup>
                  <form.AppField name="email">
                    {(field) => (
                      <field.TextField
                        label="邮箱"
                        required
                        type="email"
                        autoComplete="email"
                        inputMode="email"
                        placeholder="admin@example.com"
                      />
                    )}
                  </form.AppField>
                  <form.AppField name="password">
                    {(field) => (
                      <field.TextField
                        label="密码"
                        required
                        type="password"
                        autoComplete="current-password"
                        placeholder="请输入密码"
                      />
                    )}
                  </form.AppField>
                  <form.AppForm>
                    <form.SubmitButton className="w-full">
                      登录
                    </form.SubmitButton>
                  </form.AppForm>
                </FieldGroup>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
