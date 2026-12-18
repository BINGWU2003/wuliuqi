"use client";
import { useState, useEffect, useRef, useCallback } from "react";
import {
  defaultPermissions,
  type Permission,
  type Authorization,
} from "@wuliuqi/validators";
import { PermissionPicker } from "@/features/platform/components/permission-picker";
import { Button } from "@/components/ui/button";
import { requestJson } from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";
export function Consent({
  request,
  email,
  existing,
}: {
  request: Authorization;
  email: string;
  existing?: { id: string; permissions: Permission[] };
}) {
  const auto = existing && !request.mode;
  const [permissions, setPermissions] = useState<Permission[]>(() => {
    const list = existing?.permissions ?? defaultPermissions;
    return request.mode === "private"
      ? Array.from(new Set<Permission>([...list, "cost", "email"]))
      : list;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const started = useRef(false);
  const submit = useCallback(
    async (allow: boolean) => {
      setBusy(true);
      setError("");
      try {
        const body =
          allow && existing
            ? {
                action: "resume",
                request,
                id: existing.id,
                permissions: auto ? undefined : permissions,
              }
            : { action: "authorize", request, allow, permissions };
        const { redirect } = await requestJson<{ redirect: string }>(
          "/api/platform",
          { method: "POST", body: JSON.stringify(body) },
        );
        location.replace(redirect);
      } catch (e) {
        setError(errorMessage(e, "授权失败，请重新运行 wlq login"));
        setBusy(false);
      }
    },
    [auto, existing, permissions, request],
  );
  useEffect(() => {
    if (auto && !started.current) {
      started.current = true;
      void submit(true);
    }
  }, [auto, submit]);
  return (
    <main className="min-h-svh bg-muted/40 grid place-items-center p-4 sm:p-8">
      <section className="w-full max-w-xl rounded-2xl border bg-card p-5 shadow-sm sm:p-8 space-y-5">
        <header className="space-y-2">
          <p className="text-xs font-semibold tracking-widest text-muted-foreground">
            五六七 CLI
          </p>
          <h1 className="text-2xl font-semibold">
            {auto
              ? "正在登录"
              : existing
                ? "编辑设备权限"
                : "授权设备访问你的账号"}
          </h1>
          <p className="text-sm text-muted-foreground break-all">
            {email} · {request.device_name}
          </p>
        </header>
        {!auto && (
          <>
            <p className="text-sm">
              仅在你刚刚于本机运行登录命令时确认。
              {existing
                ? "保存后权限立即生效，待审批操作将失效。"
                : "授权有效期 30 天，可在开放平台随时撤销。"}
            </p>
            <PermissionPicker
              value={permissions}
              onChange={setPermissions}
              disabled={busy}
            />
            <p className="text-xs text-muted-foreground">
              改价、批量操作和删除仍需网页审批。批量操作还需勾选对应的操作权限。
            </p>
          </>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {(!auto || error) && (
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => void submit(false)}
            >
              取消
            </Button>
            <Button disabled={busy} onClick={() => void submit(true)}>
              {busy
                ? "正在处理…"
                : auto
                  ? "重试"
                  : existing
                    ? "保存并登录"
                    : "确认授权"}
            </Button>
          </div>
        )}
      </section>
    </main>
  );
}
