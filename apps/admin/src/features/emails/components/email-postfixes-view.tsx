"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AdminEmailPostfix } from "@wuliuqi/types";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { DataTableSkeleton } from "@/components/data-table/data-table-skeleton";
import { HelpTooltip } from "@/components/help-tooltip";
import { Icons } from "@/components/icons";
import PageContainer from "@/components/layout/page-container";
import { AlertModal } from "@/components/modal/alert-modal";
import { EnabledStatusBadge } from "@/components/status-badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  createEmailPostfix,
  deleteEmailPostfix,
  fetchEmailPostfixes,
  updateEmailPostfix,
} from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";
import { ValidatedForm } from "@/components/forms/validation";
import { useAppForm } from "@/lib/form";
import { cn } from "@/lib/utils";

const createPostfixSchema = z.object({
  postfix: z
    .string()
    .trim()
    .min(2, "请输入有效的邮箱后缀")
    .max(255, "后缀不能超过 255 个字符")
    .refine((v) => v.startsWith("@"), "后缀需以 @ 开头"),
  sortOrder: z
    .number({ error: "请输入排序值" })
    .int("排序值必须为整数")
    .min(0, "排序值不能小于 0"),
});

export function EmailPostfixesView() {
  const queryClient = useQueryClient();
  const [deleteTarget, setDeleteTarget] = useState<AdminEmailPostfix | null>(
    null,
  );

  const postfixesQuery = useQuery({
    queryKey: ["email-postfixes"],
    queryFn: fetchEmailPostfixes,
  });

  const invalidate = () =>
    void queryClient.invalidateQueries({ queryKey: ["email-postfixes"] });

  const createMutation = useMutation({
    mutationFn: (payload: { postfix: string; sortOrder: number }) =>
      createEmailPostfix({ enabled: true, ...payload }),
    onSuccess: () => {
      toast.success("邮箱后缀已创建");
      invalidate();
    },
  });

  const toggleMutation = useMutation({
    mutationFn: (item: AdminEmailPostfix) =>
      updateEmailPostfix(item.id, { enabled: !item.enabled }),
    onSuccess: (_, item) => {
      toast.success(item.enabled ? "邮箱后缀已停用" : "邮箱后缀已启用");
      invalidate();
    },
    onError: (err) => toast.error(errorMessage(err, "更新邮箱后缀失败")),
  });

  const deleteMutation = useMutation({
    mutationFn: (item: AdminEmailPostfix) => deleteEmailPostfix(item.id),
    onSuccess: () => {
      setDeleteTarget(null);
      toast.success("邮箱后缀已删除");
      invalidate();
    },
    onError: (err) => toast.error(errorMessage(err, "删除邮箱后缀失败")),
  });

  const form = useAppForm({
    defaultValues: {
      postfix: "",
      sortOrder: 0 as number | undefined,
    },
    validators: { onChange: createPostfixSchema },
    onSubmit: async ({ value }) => {
      await createMutation.mutateAsync({
        postfix: value.postfix.trim(),
        sortOrder: value.sortOrder ?? 0,
      });
      form.reset();
    },
  });

  const postfixes = postfixesQuery.data ?? [];
  const busy =
    createMutation.isPending ||
    toggleMutation.isPending ||
    deleteMutation.isPending;

  return (
    <PageContainer
      pageTitle="邮箱后缀管理"
      pageDescription={`全局共用 ${postfixes.length} 个邮箱后缀。`}
      pageHeaderAction={
        <Link
          href="/dashboard/emails"
          className={cn(buttonVariants({ variant: "outline" }))}
        >
          <Icons.chevronLeft className="size-4" />
          返回邮箱列表
        </Link>
      }
    >
      <div className="space-y-6">
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle className="text-base">新增后缀</CardTitle>
            <CardDescription>域名后缀须以 @ 开头。</CardDescription>
          </CardHeader>
          <CardContent>
            <ValidatedForm
              form={form}
              className="grid items-start gap-3 sm:grid-cols-[minmax(180px,1fr)_140px_auto]"
            >
              <form.AppField name="postfix">
                {(field) => (
                  <field.TextField
                    label="域名后缀"
                    required
                    placeholder="例如 @163.com"
                  />
                )}
              </form.AppField>
              <form.AppField name="sortOrder">
                {(field) => (
                  <field.TextField
                    label="排序值"
                    required
                    help="数值越小，后缀越靠前。"
                    type="number"
                    min={0}
                  />
                )}
              </form.AppField>
              <div className="sm:pt-6">
                <form.AppForm>
                  <form.SubmitButton
                    disabled={busy}
                    className="w-full sm:w-auto"
                  >
                    <Icons.add className="size-4" />
                    新增
                  </form.SubmitButton>
                </form.AppForm>
              </div>
            </ValidatedForm>
          </CardContent>
        </Card>

        {postfixesQuery.isLoading ? (
          <DataTableSkeleton
            columnCount={5}
            rowCount={5}
            withViewOptions={false}
            withPagination={false}
            cellWidths={["220px", "96px", "120px", "96px", "140px"]}
          />
        ) : (
          <Card
            aria-busy={postfixesQuery.isFetching || undefined}
            className={cn(
              "overflow-hidden py-0 shadow-none transition-opacity",
              postfixesQuery.isFetching && "opacity-60 delay-150",
            )}
          >
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>后缀</TableHead>
                  <TableHead>
                    <span className="inline-flex items-center gap-1">
                      状态
                      <HelpTooltip label="后缀状态">
                        停用后，新增邮箱时无法选择该后缀，已有邮箱不受影响。
                      </HelpTooltip>
                    </span>
                  </TableHead>
                  <TableHead>使用中邮箱</TableHead>
                  <TableHead>排序</TableHead>
                  <TableHead className="text-right">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {postfixes.length === 0 ? (
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={5} className="p-0 text-center">
                      <Empty className="border-0 py-10">
                        <EmptyHeader>
                          <EmptyMedia variant="icon">
                            <Icons.mail />
                          </EmptyMedia>
                          <EmptyTitle>暂无邮箱后缀</EmptyTitle>
                          <EmptyDescription>
                            在上方表单新增并启用常用邮箱后缀，添加邮箱时可直接选用。
                          </EmptyDescription>
                        </EmptyHeader>
                      </Empty>
                    </TableCell>
                  </TableRow>
                ) : (
                  postfixes.map((postfix) => (
                    <TableRow key={postfix.id}>
                      <TableCell className="font-mono font-medium">
                        {postfix.postfix}
                      </TableCell>
                      <TableCell>
                        <EnabledStatusBadge enabled={postfix.enabled} />
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {postfix.usageCount}
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {postfix.sortOrder}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-3">
                          <button
                            type="button"
                            className="text-primary hover:text-primary/80 inline-flex cursor-pointer items-center gap-1 text-xs font-medium whitespace-nowrap transition-colors outline-none focus-visible:underline disabled:pointer-events-none disabled:opacity-40"
                            disabled={busy}
                            onClick={() => toggleMutation.mutate(postfix)}
                          >
                            {postfix.enabled ? (
                              <>
                                <Icons.ban className="size-3.5" />
                                停用
                              </>
                            ) : (
                              <>
                                <Icons.circleCheck className="size-3.5" />
                                启用
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            className="text-destructive hover:text-destructive/80 inline-flex cursor-pointer items-center gap-1 text-xs font-medium whitespace-nowrap transition-colors outline-none focus-visible:underline disabled:pointer-events-none disabled:opacity-40"
                            aria-label={`删除邮箱后缀 ${postfix.postfix}`}
                            title={
                              postfix.usageCount > 0
                                ? "已被邮箱使用，只能停用"
                                : `删除邮箱后缀 ${postfix.postfix}`
                            }
                            disabled={busy || postfix.usageCount > 0}
                            onClick={() => setDeleteTarget(postfix)}
                          >
                            <Icons.trash className="size-3.5" />
                            删除
                          </button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </Card>
        )}
      </div>

      <AlertModal
        isOpen={Boolean(deleteTarget)}
        loading={deleteMutation.isPending}
        title="删除邮箱后缀"
        description={`确认删除 ${deleteTarget?.postfix ?? ""}？删除后不会再作为邮箱候选后缀。`}
        confirmLabel="删除后缀"
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget);
        }}
      />
    </PageContainer>
  );
}
