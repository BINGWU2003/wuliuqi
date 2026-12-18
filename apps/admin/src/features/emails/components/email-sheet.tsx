"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  DEFAULT_GAME_KEY,
  EMAIL_BIND_STATUS,
  EMAIL_BIND_STATUS_LABELS,
  type EmailBindStatus,
} from "@wuliuqi/types";
import Link from "next/link";
import { useEffect, useMemo } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Icons } from "@/components/icons";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  createEmail,
  fetchEmail,
  fetchEmailPostfixes,
  updateEmail,
} from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";
import { ValidatedForm } from "@/components/forms/validation";
import { useAppForm } from "@/lib/form";

const emailFormSchema = z.object({
  prefix: z
    .string()
    .trim()
    .min(1, "请输入邮箱前缀")
    .max(64, "邮箱前缀不能超过 64 个字符")
    .refine((v) => !v.includes("@"), "邮箱前缀不能包含 @"),
  postfix: z.string().min(1, "请选择邮箱后缀"),
  bindStatus: z.string().min(1, "请选择绑定状态"),
});

export function EmailSheet({
  open,
  emailId,
  onClose,
}: {
  open: boolean;
  emailId?: number;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const gameKey = DEFAULT_GAME_KEY;

  const postfixesQuery = useQuery({
    queryKey: ["email-postfixes"],
    queryFn: fetchEmailPostfixes,
    enabled: open,
  });

  const emailQuery = useQuery({
    queryKey: ["emails", "detail", emailId],
    queryFn: () => fetchEmail(emailId!, gameKey),
    enabled: open && Boolean(emailId),
  });

  const postfixOptions = useMemo(
    () => postfixesQuery.data ?? [],
    [postfixesQuery.data],
  );
  const boundAccountId = emailId
    ? (emailQuery.data?.boundAccountId ?? null)
    : null;
  const isLinkedToAccount = Boolean(emailId && boundAccountId);
  const hasEnabledPostfix = postfixOptions.some((option) => option.enabled);

  const saveMutation = useMutation({
    mutationFn: (payload: {
      prefix: string;
      postfix: string;
      bindStatus: EmailBindStatus;
    }) =>
      emailId
        ? updateEmail(emailId, { ...payload, gameKey })
        : createEmail({ ...payload, gameKey }),
    onSuccess: () => {
      toast.success(emailId ? "邮箱已保存" : "邮箱已创建");
      void queryClient.invalidateQueries({ queryKey: ["emails"] });
      void queryClient.invalidateQueries({ queryKey: ["email-postfixes"] });
      onClose();
    },
  });

  const form = useAppForm({
    defaultValues: {
      prefix: "",
      postfix: "@163.com",
      bindStatus: String(EMAIL_BIND_STATUS.unbound),
    },
    validators: { onChange: emailFormSchema },
    onSubmit: async ({ value }) => {
      if (isLinkedToAccount || (!emailId && !hasEnabledPostfix)) return;
      const bindStatus: EmailBindStatus =
        value.bindStatus === String(EMAIL_BIND_STATUS.bound)
          ? EMAIL_BIND_STATUS.bound
          : EMAIL_BIND_STATUS.unbound;
      await saveMutation.mutateAsync({
        prefix: value.prefix.trim(),
        postfix: value.postfix,
        bindStatus,
      });
    },
  });

  useEffect(() => {
    if (!open) return;
    if (!emailId) {
      const firstEnabled = postfixOptions.find((option) => option.enabled);
      form.reset({
        prefix: "",
        postfix: firstEnabled?.postfix ?? "@163.com",
        bindStatus: String(EMAIL_BIND_STATUS.unbound),
      });
    }
  }, [open, emailId, postfixOptions, form]);

  useEffect(() => {
    if (!open || !emailId || !emailQuery.data) return;
    form.reset({
      prefix: emailQuery.data.prefix,
      postfix: emailQuery.data.postfix,
      bindStatus: String(emailQuery.data.bindStatus),
    });
  }, [open, emailId, emailQuery.data, form]);

  const loading =
    postfixesQuery.isLoading || (Boolean(emailId) && emailQuery.isLoading);
  const loadFailed =
    postfixesQuery.isError || (Boolean(emailId) && emailQuery.isError);

  const bindStatusOptions = [
    {
      value: String(EMAIL_BIND_STATUS.unbound),
      label: EMAIL_BIND_STATUS_LABELS[EMAIL_BIND_STATUS.unbound],
    },
    {
      value: String(EMAIL_BIND_STATUS.bound),
      label: EMAIL_BIND_STATUS_LABELS[EMAIL_BIND_STATUS.bound],
    },
  ];

  return (
    <Sheet
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !saveMutation.isPending) {
          onClose();
        }
      }}
    >
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-lg">
        <SheetHeader className="border-b px-6 py-4">
          <SheetTitle>{emailId ? "编辑邮箱" : "新建邮箱"}</SheetTitle>
          <SheetDescription>
            维护邮箱前缀、后缀域名及当前绑定状态。
          </SheetDescription>
        </SheetHeader>

        <ValidatedForm
          form={form}
          id="email-sheet-form"

          className="flex-1 space-y-4 overflow-y-auto px-6 py-5"
        >
          {loading ? (
            <div
              role="status"
              aria-label="邮箱表单加载中"
              className="space-y-5"
            >
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="space-y-2">
                  <Skeleton className="h-4 w-20" />
                  <Skeleton className="h-9 w-full" />
                </div>
              ))}
              <div className="border-border space-y-2 rounded-lg border p-3">
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="h-5 w-48" />
              </div>
            </div>
          ) : loadFailed ? (
            <Alert variant="destructive">
              <Icons.alertCircle className="size-4" />
              <AlertDescription>
                {errorMessage(
                  emailQuery.error ?? postfixesQuery.error,
                  "加载邮箱数据失败",
                )}
              </AlertDescription>
            </Alert>
          ) : (
            <FieldGroup>
              {isLinkedToAccount ? (
                <Alert>
                  <Icons.info className="size-4" />
                  <AlertDescription>
                    已关联账号{" "}
                    <Link
                      className="text-primary font-medium underline underline-offset-4"
                      href={`/dashboard/accounts?edit=${boundAccountId}`}
                      onClick={onClose}
                    >
                      #{boundAccountId}
                    </Link>
                    ，邮箱信息不可修改。
                  </AlertDescription>
                </Alert>
              ) : null}

              <form.AppField name="prefix">
                {(field) => (
                  <field.TextField
                    label="邮箱前缀"
                    required
                    disabled={isLinkedToAccount}
                    placeholder="例如 codm_001"
                  />
                )}
              </form.AppField>

              <form.Subscribe selector={(state) => state.values.postfix}>
                {(currentPostfix) => {
                  const selectable = postfixOptions
                    .filter(
                      (opt) => opt.enabled || opt.postfix === currentPostfix,
                    )
                    .map((opt) => ({
                      value: opt.postfix,
                      label: `${opt.postfix}${opt.enabled ? "" : "（已停用）"}`,
                    }));
                  return (
                    <form.AppField name="postfix">
                      {(field) => (
                        <field.SelectField
                          label="邮箱后缀"
                          required
                          disabled={isLinkedToAccount}
                          options={selectable}
                        />
                      )}
                    </form.AppField>
                  );
                }}
              </form.Subscribe>

              <form.AppField name="bindStatus">
                {(field) => (
                  <field.SelectField
                    label="绑定状态"
                    required
                    disabled={isLinkedToAccount}
                    options={bindStatusOptions}
                  />
                )}
              </form.AppField>

              <form.Subscribe
                selector={(state) => ({
                  prefix: state.values.prefix,
                  postfix: state.values.postfix,
                })}
              >
                {({ prefix, postfix }) => (
                  <div className="bg-muted/60 rounded-lg border p-3.5 text-sm">
                    <div className="text-muted-foreground text-xs">
                      完整邮箱预览
                    </div>
                    <div className="mt-1 font-mono font-medium break-all">
                      {prefix || "prefix"}
                      {postfix}
                    </div>
                    {!hasEnabledPostfix ? (
                      <p className="text-destructive mt-2 text-xs">
                        当前没有启用的邮箱后缀，请先前往「邮箱后缀」页面新增并启用。
                      </p>
                    ) : null}
                  </div>
                )}
              </form.Subscribe>
            </FieldGroup>
          )}
        </ValidatedForm>

        <SheetFooter className="bg-muted/50 shrink-0 flex-col-reverse border-t px-6 py-4 sm:flex-row sm:justify-end">
          <Button
            variant="outline"
            type="button"
            disabled={saveMutation.isPending}
            onClick={onClose}
          >
            取消
          </Button>
          <form.AppForm>
            <form.SubmitButton
              form="email-sheet-form"
              disabled={
                loading ||
                isLinkedToAccount ||
                loadFailed ||
                (!emailId && !hasEnabledPostfix)
              }
            >
              保存邮箱
            </form.SubmitButton>
          </form.AppForm>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
