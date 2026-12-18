"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import type { listPublications } from "@wuliuqi/domain";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { CellTooltip } from "@/components/cell-tooltip";
import { DataTable } from "@/components/data-table/data-table";
import { DataTableSkeleton } from "@/components/data-table/data-table-skeleton";
import { Icons } from "@/components/icons";
import { AlertModal } from "@/components/modal/alert-modal";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { FieldGroup } from "@/components/ui/field";
import { LoadingButton } from "@/components/ui/loading-button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  XIANYU_ENDPOINT,
  XIANYU_PUBLICATION_PROGRESS_LABELS,
} from "@/features/xianyu/constants";
import { useDataTable } from "@/hooks/use-data-table";
import { requestJson } from "@/lib/client-api";
import type { DataTableFeatures } from "@/lib/data-table-features";
import { errorMessage } from "@/lib/feedback";
import { useAppForm } from "@/lib/form";
import { cn } from "@/lib/utils";

type PublicationRow = Awaited<ReturnType<typeof listPublications>>[number];
type PublicationsResponse = {
  view: "publications";
  result: {
    enabled: boolean;
    list: PublicationRow[];
  };
};

const recoverFormSchema = z.object({
  productId: z
    .string()
    .trim()
    .refine(
      (val) => val === "" || /^[1-9]\d{0,18}$/.test(val),
      "请输入有效的纯数字管家商品 ID",
    ),
});

export function usePublicationTasksQuery() {
  return useQuery({
    queryKey: ["xianyu", "publications"],
    queryFn: () =>
      requestJson<PublicationsResponse>(`${XIANYU_ENDPOINT}?view=publications`),
  });
}

function canRecoverRow(row: PublicationRow) {
  return (
    row.state === "unknown" ||
    (row.stale && ["creating", "pending", "running"].includes(row.state))
  );
}

export function PublicationTasks() {
  const queryClient = useQueryClient();
  const { data, error, isLoading, isFetching } = usePublicationTasksQuery();

  const [recoverTarget, setRecoverTarget] = useState<PublicationRow | null>(
    null,
  );
  const [confirmRecover, setConfirmRecover] = useState<{
    row: PublicationRow;
    productId?: string;
  } | null>(null);

  const actionMutation = useMutation({
    mutationFn: (payload: object) =>
      requestJson(XIANYU_ENDPOINT, {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: (_, variables) => {
      const action = (variables as { action?: string }).action;
      if (action === "recover") {
        setConfirmRecover(null);
        setRecoverTarget(null);
        toast.success("任务已恢复为待提交，请核对后重新提交");
      } else {
        toast.success("已触发发布任务处理");
      }
      void queryClient.invalidateQueries({ queryKey: ["xianyu"] });
    },
    onError: (err) => toast.error(errorMessage(err, "任务操作失败")),
  });

  const recoverForm = useAppForm({
    defaultValues: {
      productId: "",
    },
    validators: {
      onSubmit: recoverFormSchema,
    },
    onSubmit: ({ value }) => {
      if (!recoverTarget) return;
      const needsProductId =
        !recoverTarget.productId && recoverTarget.state !== "running";
      const trimmed = value.productId.trim();
      if (needsProductId && !trimmed) {
        toast.error("请输入已核实的管家商品 ID");
        return;
      }
      setConfirmRecover({
        row: recoverTarget,
        productId: trimmed || undefined,
      });
    },
  });

  const enabled = data?.result.enabled ?? false;
  const rows = useMemo(() => data?.result.list ?? [], [data?.result.list]);
  const pendingAccountId = actionMutation.isPending
    ? (actionMutation.variables as { accountId?: number } | undefined)
        ?.accountId
    : undefined;

  const columns = useMemo<ColumnDef<DataTableFeatures, PublicationRow>[]>(
    () => [
      {
        id: "serial",
        accessorKey: "serial",
        header: "账号编号",
        size: 128,
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => (
          <Link
            className="text-primary font-mono font-medium underline underline-offset-4"
            href={`/dashboard/accounts?edit=${row.original.id}`}
          >
            {row.original.serial}
          </Link>
        ),
      },
      {
        id: "target",
        accessorKey: "target",
        header: "目标操作",
        size: 112,
        enableSorting: false,
        cell: ({ row }) => (
          <Badge variant="outline">
            {row.original.target === 1 ? "上架及更新" : "停止销售"}
          </Badge>
        ),
      },
      {
        id: "state",
        accessorKey: "state",
        header: "任务状态",
        size: 120,
        enableSorting: false,
        cell: ({ row }) => {
          const state = row.original.state;
          return (
            <Badge
              variant={
                state === "failed" || state === "unknown"
                  ? "destructive"
                  : "secondary"
              }
            >
              {XIANYU_PUBLICATION_PROGRESS_LABELS[state] ?? state}
            </Badge>
          );
        },
      },
      {
        id: "productId",
        accessorKey: "productId",
        header: "管家 ID",
        size: 148,
        enableSorting: false,
        cell: ({ row }) => (
          <span className="text-muted-foreground font-mono text-xs">
            {row.original.productId || "—"}
          </span>
        ),
      },
      {
        id: "message",
        accessorKey: "message",
        header: "状态说明",
        size: 280,
        enableSorting: false,
        cell: ({ row }) => (
          <CellTooltip
            text={row.original.message || "—"}
            className="text-muted-foreground max-w-68 text-xs"
          />
        ),
      },
      {
        id: "actions",
        header: "操作",
        size: 180,
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => {
          const item = row.original;
          const recoverable = canRecoverRow(item);
          const actionable = ["queued", "failed", "pending"].includes(
            item.state,
          );

          return (
            <div className="flex items-center justify-end gap-1.5">
              {recoverable ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!enabled || actionMutation.isPending}
                  onClick={() => {
                    recoverForm.reset({ productId: "" });
                    setRecoverTarget(item);
                  }}
                >
                  恢复任务
                </Button>
              ) : null}
              {actionable ? (
                <LoadingButton
                  size="sm"
                  variant="outline"
                  loading={pendingAccountId === item.id}
                  loadingLabel="处理中…"
                  disabled={!enabled || actionMutation.isPending}
                  onClick={() =>
                    actionMutation.mutate({
                      action: "publication",
                      mode: item.state === "pending" ? "check" : "retry",
                      accountId: item.id,
                      version: item.version,
                    })
                  }
                >
                  {item.state === "pending" ? "核对结果" : "重新提交"}
                </LoadingButton>
              ) : null}
            </div>
          );
        },
      },
    ],
    [actionMutation, enabled, pendingAccountId, recoverForm],
  );

  const { table } = useDataTable({
    data: rows,
    columns,
    mode: "client",
    initialState: {
      pagination: { pageIndex: 0, pageSize: 100 },
      columnPinning: { start: [], end: ["actions"] },
    },
    getRowId: (row) => String(row.id),
  });

  const emptyState = (
    <Empty className="border-0 py-10">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icons.checks />
        </EmptyMedia>
        <EmptyTitle>暂无待处理发布任务</EmptyTitle>
        <EmptyDescription>
          当前没有等待重试或平台确认的闲鱼发布任务。
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );

  const needsProductId = Boolean(
    recoverTarget &&
    !recoverTarget.productId &&
    recoverTarget.state !== "running",
  );

  return (
    <div className="space-y-4">
      {error ? (
        <Alert variant="destructive">
          <Icons.alertCircle className="size-4" />
          <AlertDescription>
            {errorMessage(error, "加载发布任务失败")}
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <Badge variant={enabled ? "secondary" : "outline"}>
            {enabled ? "已启用闲鱼写入" : "闲鱼写入未启用"}
          </Badge>
          <span className="text-muted-foreground">
            展示最近 100 个待处理发布任务
          </span>
        </div>
      </div>

      {/* Desktop DataTable */}
      <div className="hidden min-h-[340px] flex-col sm:flex">
        {isLoading && !data ? (
          <DataTableSkeleton
            columnCount={6}
            rowCount={5}
            withViewOptions={false}
            withPagination={false}
            cellWidths={["128px", "112px", "120px", "148px", "280px", "180px"]}
          />
        ) : (
          <DataTable
            table={table}
            emptyState={emptyState}
            showPagination={false}
            aria-busy={isFetching || undefined}
            className={cn(
              "transition-opacity",
              isFetching && "opacity-60 delay-150",
            )}
          />
        )}
      </div>

      {/* Mobile Cards */}
      <div
        aria-busy={isFetching || undefined}
        className={cn(
          "space-y-3 transition-opacity sm:hidden",
          !isLoading && isFetching && "opacity-60 delay-150",
        )}
      >
        {isLoading && !data ? (
          Array.from({ length: 3 }).map((_, index) => (
            <Card key={index} className="py-0 shadow-none">
              <CardContent className="space-y-2 p-4">
                <div className="flex items-center gap-2">
                  <Skeleton className="h-4 w-20" />
                  <Skeleton className="h-5 w-16 rounded-full" />
                  <Skeleton className="h-5 w-16 rounded-full" />
                </div>
                <Skeleton className="h-3.5 w-full" />
              </CardContent>
            </Card>
          ))
        ) : rows.length === 0 ? (
          <div className="border-border rounded-xl border">{emptyState}</div>
        ) : (
          rows.map((row) => (
            <Card key={row.id} className="py-0 shadow-none">
              <CardContent className="space-y-2.5 p-4 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    className="text-primary font-mono font-medium underline underline-offset-4"
                    href={`/dashboard/accounts?edit=${row.id}`}
                  >
                    {row.serial}
                  </Link>
                  <Badge variant="outline">
                    {row.target === 1 ? "上架及更新" : "停止销售"}
                  </Badge>
                  <Badge
                    variant={
                      row.state === "failed" || row.state === "unknown"
                        ? "destructive"
                        : "secondary"
                    }
                  >
                    {XIANYU_PUBLICATION_PROGRESS_LABELS[row.state] ?? row.state}
                  </Badge>
                </div>
                {row.productId ? (
                  <p className="text-muted-foreground font-mono text-xs">
                    管家 {row.productId}
                  </p>
                ) : null}
                {row.message ? (
                  <p className="text-muted-foreground text-xs">{row.message}</p>
                ) : null}
                <div className="flex flex-wrap gap-2 pt-1">
                  {canRecoverRow(row) ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!enabled || actionMutation.isPending}
                      onClick={() => {
                        recoverForm.reset({ productId: "" });
                        setRecoverTarget(row);
                      }}
                    >
                      恢复任务
                    </Button>
                  ) : null}
                  {["queued", "failed", "pending"].includes(row.state) ? (
                    <LoadingButton
                      size="sm"
                      variant="outline"
                      loading={pendingAccountId === row.id}
                      loadingLabel="处理中…"
                      disabled={!enabled || actionMutation.isPending}
                      onClick={() =>
                        actionMutation.mutate({
                          action: "publication",
                          mode: row.state === "pending" ? "check" : "retry",
                          accountId: row.id,
                          version: row.version,
                        })
                      }
                    >
                      {row.state === "pending" ? "核对结果" : "重新提交"}
                    </LoadingButton>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {/* Recover Task Dialog */}
      <Dialog
        open={Boolean(recoverTarget)}
        onOpenChange={(open) => {
          if (!open && !actionMutation.isPending) {
            setRecoverTarget(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>恢复发布任务</DialogTitle>
            <DialogDescription>
              账号 {recoverTarget?.serial} ·
              仅将任务状态重置为「等待提交」，不会自动重发。
            </DialogDescription>
          </DialogHeader>
          <form
            id="recover-publication-form"
            onSubmit={(e) => {
              e.preventDefault();
              void recoverForm.handleSubmit();
            }}
          >
            <FieldGroup>
              {needsProductId ? (
                <recoverForm.AppField name="productId">
                  {(field) => (
                    <field.TextField
                      label="已核实的管家商品 ID"
                      required
                      className="font-mono"
                      placeholder="请输入闲管家商品纯数字 ID"
                      description="创建结果未知时，请先在闲鱼管家确认是否已生成商品并填写其编号。"
                    />
                  )}
                </recoverForm.AppField>
              ) : (
                <p className="text-muted-foreground text-sm">
                  当前任务已具备关联信息或处于执行超时状态，可直接恢复为「等待提交」。
                </p>
              )}
            </FieldGroup>
          </form>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setRecoverTarget(null)}
            >
              取消
            </Button>
            <Button type="submit" form="recover-publication-form">
              下一步
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertModal
        isOpen={Boolean(confirmRecover)}
        loading={actionMutation.isPending}
        title="确认恢复发布任务"
        description={`确认恢复账号 ${confirmRecover?.row.serial ?? ""} 的发布任务${confirmRecover?.productId ? `（绑定管家商品 ID ${confirmRecover.productId}）` : ""}？恢复后状态将重置为「等待提交」，需人工核对后再重新提交。`}
        confirmLabel="确认恢复"
        onClose={() => setConfirmRecover(null)}
        onConfirm={() => {
          if (!confirmRecover) return;
          actionMutation.mutate({
            action: "recover",
            accountId: confirmRecover.row.id,
            version: confirmRecover.row.version,
            productId: confirmRecover.productId,
          });
        }}
      />
    </div>
  );
}
