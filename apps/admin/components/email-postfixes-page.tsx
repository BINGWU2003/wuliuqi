"use client";

import type { AdminEmailPostfix } from "@wuliuqi/types";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@wuliuqi/ui/components/alert-dialog";
import { Button } from "@wuliuqi/ui/components/button";
import { Input } from "@wuliuqi/ui/components/input";
import { Skeleton } from "@wuliuqi/ui/components/skeleton";
import { Spinner } from "@wuliuqi/ui/components/spinner";
import { toast } from "@wuliuqi/ui/components/sonner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@wuliuqi/ui/components/table";
import { AlertTriangle, ArrowLeft, AtSign, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { StudioStatusBadge } from "@/components/status-badge";
import {
  CopyableText,
  StudioEmptyState,
  StudioPageHeader,
  StudioSectionPanel,
} from "@/components/studio-primitives";
import {
  createEmailPostfix,
  deleteEmailPostfix,
  fetchEmailPostfixes,
  updateEmailPostfix,
} from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";

type PendingAction =
  | { id: number; name: "delete" | "toggle" }
  | { id: "create"; name: "create" }
  | null;

export function EmailPostfixesPage() {
  const [postfixes, setPostfixes] = useState<AdminEmailPostfix[]>([]);
  const [postfixValue, setPostfixValue] = useState("");
  const [sortOrder, setSortOrder] = useState(0);
  const [deleteTarget, setDeleteTarget] = useState<AdminEmailPostfix | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);

  const loadPostfixes = useCallback(async () => {
    setLoading(true);

    try {
      setPostfixes(await fetchEmailPostfixes());
    } catch (loadError) {
      toast.error(errorMessage(loadError, "加载邮箱后缀失败"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPostfixes();
  }, [loadPostfixes]);

  async function createPostfix(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (pendingAction || !postfixValue.trim()) {
      return;
    }

    setPendingAction({ id: "create", name: "create" });

    try {
      await createEmailPostfix({
        enabled: true,
        postfix: postfixValue,
        sortOrder,
      });
      setPostfixValue("");
      setSortOrder(0);
      await loadPostfixes();
      toast.success("邮箱后缀已创建");
    } catch (createError) {
      toast.error(errorMessage(createError, "创建邮箱后缀失败"));
    } finally {
      setPendingAction(null);
    }
  }

  async function togglePostfix(postfix: AdminEmailPostfix) {
    if (pendingAction) {
      return;
    }

    setPendingAction({ id: postfix.id, name: "toggle" });

    try {
      await updateEmailPostfix(postfix.id, { enabled: !postfix.enabled });
      await loadPostfixes();
      toast.success(postfix.enabled ? "邮箱后缀已停用" : "邮箱后缀已启用");
    } catch (toggleError) {
      toast.error(errorMessage(toggleError, "更新邮箱后缀失败"));
    } finally {
      setPendingAction(null);
    }
  }

  async function confirmDeletePostfix() {
    if (!deleteTarget || pendingAction) {
      return;
    }

    setPendingAction({ id: deleteTarget.id, name: "delete" });

    try {
      await deleteEmailPostfix(deleteTarget.id);
      setDeleteTarget(null);
      await loadPostfixes();
      toast.success("邮箱后缀已删除");
    } catch (deleteError) {
      toast.error(errorMessage(deleteError, "删除邮箱后缀失败"));
    } finally {
      setPendingAction(null);
    }
  }

  const createPending = pendingAction?.id === "create";
  const deletePending =
    pendingAction?.name === "delete" ? pendingAction.id : null;
  const togglePending =
    pendingAction?.name === "toggle" ? pendingAction.id : null;

  return (
    <div className="space-y-4">
      <StudioPageHeader
        actions={
          <Button asChild size="sm" variant="outline">
            <Link href="/emails">
              <ArrowLeft className="size-3.5" />
              返回邮箱管理
            </Link>
          </Button>
        }
        badge={
          <span className="inline-flex h-5 items-center rounded-sm border border-border bg-surface-subtle px-1.5 font-mono text-[11px] tabular-nums text-muted-foreground">
            {postfixes.length} 个
          </span>
        }
        description="配置所有游戏共用的邮箱域名后缀、排序权重与启停状态"
        title="邮箱后缀"
      />

      <StudioSectionPanel
        description="添加以 @ 开头的邮箱域名后缀，新建后默认启用"
        title="新增后缀"
      >
        <form
          className="grid gap-2.5 sm:grid-cols-[minmax(200px,1fr)_140px_auto]"
          onSubmit={createPostfix}
        >
          <Input
            className="h-8 bg-background font-mono text-xs"
            placeholder="@163.com"
            required
            value={postfixValue}
            onChange={(event) => setPostfixValue(event.target.value)}
          />
          <Input
            aria-label="排序值"
            className="h-8 bg-background font-mono text-xs tabular-nums"
            min={0}
            placeholder="排序值"
            type="number"
            value={sortOrder}
            onChange={(event) => setSortOrder(Number(event.target.value))}
          />
          <Button
            className="h-8"
            disabled={createPending}
            size="sm"
            type="submit"
            variant="brand"
          >
            {createPending ? (
              <Spinner className="size-3.5" />
            ) : (
              <Plus className="size-3.5" />
            )}
            新增后缀
          </Button>
        </form>
      </StudioSectionPanel>

      <div className="overflow-hidden rounded-md border border-border bg-card">
        {/* Mobile List */}
        <div className="divide-y divide-border sm:hidden">
          {loading ? <EmailPostfixMobileSkeletons /> : null}
          {!loading
            ? postfixes.map((postfix) => (
                <div className="p-3" key={postfix.id}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <CopyableText
                        className="text-sm font-medium text-foreground"
                        label="后缀"
                        value={postfix.postfix}
                      />
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums text-muted-foreground">
                        <span>使用中 {postfix.usageCount}</span>
                        <span>·</span>
                        <span>排序 {postfix.sortOrder}</span>
                      </div>
                    </div>
                    <StudioStatusBadge
                      tone={postfix.enabled ? "emerald" : "neutral"}
                    >
                      {postfix.enabled ? "启用" : "停用"}
                    </StudioStatusBadge>
                  </div>
                  <div className="mt-3 grid grid-cols-[1fr_auto] gap-1.5 border-t border-border/70 pt-2.5">
                    <Button
                      disabled={Boolean(pendingAction)}
                      size="sm"
                      type="button"
                      variant="outline"
                      onClick={() => togglePostfix(postfix)}
                    >
                      {togglePending === postfix.id ? (
                        <Spinner className="size-3.5" />
                      ) : null}
                      {postfix.enabled ? "停用" : "启用"}
                    </Button>
                    <Button
                      aria-label={`删除邮箱后缀 ${postfix.postfix}`}
                      className="text-muted-foreground hover:text-destructive"
                      disabled={
                        Boolean(pendingAction) || postfix.usageCount > 0
                      }
                      size="icon-sm"
                      title={
                        postfix.usageCount > 0
                          ? "已被邮箱使用，只能停用"
                          : `删除邮箱后缀 ${postfix.postfix}`
                      }
                      type="button"
                      variant="ghost"
                      onClick={() => setDeleteTarget(postfix)}
                    >
                      {deletePending === postfix.id ? (
                        <Spinner className="size-3.5" />
                      ) : (
                        <Trash2 className="size-3.5" />
                      )}
                    </Button>
                  </div>
                </div>
              ))
            : null}
          {!loading && postfixes.length === 0 ? (
            <StudioEmptyState icon={AtSign} title="暂无邮箱后缀" />
          ) : null}
        </div>

        {/* Desktop Table */}
        <div className="hidden sm:block">
          <Table>
            <TableHeader>
              <TableRow className="bg-surface-subtle hover:bg-surface-subtle">
                <TableHead className="h-9 text-[11px] font-medium normal-case">
                  后缀
                </TableHead>
                <TableHead className="h-9 text-[11px] font-medium normal-case">
                  状态
                </TableHead>
                <TableHead className="h-9 text-[11px] font-medium normal-case">
                  使用中邮箱
                </TableHead>
                <TableHead className="h-9 text-[11px] font-medium normal-case">
                  排序
                </TableHead>
                <TableHead className="h-9 text-right text-[11px] font-medium normal-case">
                  操作
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? <EmailPostfixSkeletonRows /> : null}
              {!loading
                ? postfixes.map((postfix) => (
                    <TableRow
                      className="hover:bg-surface-hover/70"
                      key={postfix.id}
                    >
                      <TableCell className="py-2 text-[13px] font-medium">
                        <CopyableText label="后缀" value={postfix.postfix} />
                      </TableCell>
                      <TableCell className="py-2">
                        <StudioStatusBadge
                          tone={postfix.enabled ? "emerald" : "neutral"}
                        >
                          {postfix.enabled ? "启用" : "停用"}
                        </StudioStatusBadge>
                      </TableCell>
                      <TableCell className="py-2 font-mono text-xs tabular-nums text-muted-foreground">
                        {postfix.usageCount}
                      </TableCell>
                      <TableCell className="py-2 font-mono text-xs tabular-nums text-muted-foreground">
                        {postfix.sortOrder}
                      </TableCell>
                      <TableCell className="py-2">
                        <div className="flex justify-end gap-1">
                          <Button
                            className="h-7 px-2.5 text-xs"
                            disabled={Boolean(pendingAction)}
                            size="xs"
                            type="button"
                            variant="outline"
                            onClick={() => togglePostfix(postfix)}
                          >
                            {togglePending === postfix.id ? (
                              <Spinner className="size-3" />
                            ) : null}
                            {postfix.enabled ? "停用" : "启用"}
                          </Button>
                          <Button
                            aria-label={`删除邮箱后缀 ${postfix.postfix}`}
                            className="size-7 p-0 text-muted-foreground hover:text-destructive"
                            disabled={
                              Boolean(pendingAction) || postfix.usageCount > 0
                            }
                            size="icon-sm"
                            title={
                              postfix.usageCount > 0
                                ? "已被邮箱使用，只能停用"
                                : `删除邮箱后缀 ${postfix.postfix}`
                            }
                            type="button"
                            variant="ghost"
                            onClick={() => setDeleteTarget(postfix)}
                          >
                            {deletePending === postfix.id ? (
                              <Spinner className="size-3.5" />
                            ) : (
                              <Trash2 className="size-3.5" />
                            )}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                : null}
              {!loading && postfixes.length === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={5}>
                    <StudioEmptyState icon={AtSign} title="暂无邮箱后缀" />
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </div>
      </div>

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && deletePending === null) {
            setDeleteTarget(null);
          }
        }}
      >
        <AlertDialogContent className="border-border bg-card">
          <AlertDialogHeader>
            <div className="flex items-center gap-2.5">
              <span className="grid size-8 shrink-0 place-items-center rounded-md border border-destructive/30 bg-destructive/10 text-destructive">
                <AlertTriangle className="size-4" />
              </span>
              <AlertDialogTitle className="text-base font-medium">
                删除邮箱后缀
              </AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-xs leading-5">
              确认删除{" "}
              <span className="font-mono font-medium text-foreground">
                {deleteTarget?.postfix}
              </span>
              ？删除后不会再作为邮箱候选后缀。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletePending !== null}>
              取消
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/30"
              disabled={deletePending !== null}
              onClick={(event) => {
                event.preventDefault();
                void confirmDeletePostfix();
              }}
            >
              {deletePending !== null ? <Spinner className="size-3.5" /> : null}
              {deletePending !== null ? "删除中..." : "删除后缀"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function EmailPostfixSkeletonRows() {
  return Array.from({ length: 5 }).map((_, index) => (
    <TableRow key={index}>
      <TableCell className="py-2.5">
        <Skeleton className="h-4 w-28" />
      </TableCell>
      <TableCell className="py-2.5">
        <Skeleton className="h-5 w-14 rounded-full" />
      </TableCell>
      <TableCell className="py-2.5">
        <Skeleton className="h-4 w-8" />
      </TableCell>
      <TableCell className="py-2.5">
        <Skeleton className="h-4 w-8" />
      </TableCell>
      <TableCell className="py-2.5">
        <div className="flex justify-end gap-1.5">
          <Skeleton className="h-7 w-12" />
          <Skeleton className="h-7 w-7" />
        </div>
      </TableCell>
    </TableRow>
  ));
}

function EmailPostfixMobileSkeletons() {
  return Array.from({ length: 4 }).map((_, index) => (
    <div className="p-3" key={index}>
      <div className="space-y-2">
        <Skeleton className="h-4 w-32" />
        <div className="flex gap-2">
          <Skeleton className="h-5 w-12 rounded-full" />
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-4 w-14" />
        </div>
      </div>
      <div className="mt-3 grid grid-cols-[1fr_auto] gap-2 border-t border-border/70 pt-2.5">
        <Skeleton className="h-8" />
        <Skeleton className="h-8 w-8" />
      </div>
    </div>
  ));
}
