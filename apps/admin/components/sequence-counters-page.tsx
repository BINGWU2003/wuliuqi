"use client";

import type { SequenceCounter } from "@wuliuqi/types";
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
import { Badge } from "@wuliuqi/ui/components/badge";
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
import { AlertTriangle, Hash, Plus, RefreshCw, RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";
import { LoadingButton } from "@/components/loading-button";
import {
  CopyableText,
  StudioEmptyState,
  StudioPageHeader,
  StudioSectionPanel,
} from "@/components/studio-primitives";
import {
  createSequenceCounter,
  fetchSequenceCounters,
  nextSequenceCounterValue,
  resetSequenceCounterValue,
} from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";
import { formatDate } from "@/lib/format";

type CounterConfirmTarget =
  | { type: "next"; counterName: string }
  | { type: "reset"; counterName: string; value: number };
type CounterPendingAction =
  | { name: "create" }
  | { counterName: string; name: "next" | "reset" }
  | null;

export function SequenceCountersPage() {
  const [counters, setCounters] = useState<SequenceCounter[]>([]);
  const [counterName, setCounterName] = useState("CODM_ACCOUNT");
  const [currentValue, setCurrentValue] = useState(0);
  const [resetValues, setResetValues] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [pendingAction, setPendingAction] =
    useState<CounterPendingAction>(null);
  const [confirmTarget, setConfirmTarget] =
    useState<CounterConfirmTarget | null>(null);

  async function loadCounters() {
    setLoading(true);

    try {
      setCounters(await fetchSequenceCounters());
    } catch (loadError) {
      toast.error(errorMessage(loadError, "加载失败"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadCounters();
  }, []);

  async function createCounter(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pendingAction !== null) {
      return;
    }

    setPendingAction({ name: "create" });

    try {
      await createSequenceCounter(counterName, currentValue);
      setCounterName("");
      setCurrentValue(0);
      await loadCounters();
      toast.success("计数器已创建");
    } catch (createError) {
      toast.error(errorMessage(createError, "创建失败"));
    } finally {
      setPendingAction(null);
    }
  }

  async function confirmCounterAction() {
    if (!confirmTarget || pendingAction !== null) {
      return;
    }

    setPendingAction({
      counterName: confirmTarget.counterName,
      name: confirmTarget.type,
    });

    try {
      if (confirmTarget.type === "next") {
        const result = await nextSequenceCounterValue(
          confirmTarget.counterName,
        );
        await loadCounters();
        toast.success(`${result.counterName} 下一个值：${result.nextValue}`);
      } else {
        await resetSequenceCounterValue(
          confirmTarget.counterName,
          confirmTarget.value,
        );
        await loadCounters();
        toast.success("计数器已重置");
      }

      setConfirmTarget(null);
    } catch (actionError) {
      const fallback = confirmTarget.type === "reset" ? "重置失败" : "操作失败";
      toast.error(errorMessage(actionError, fallback));
    } finally {
      setPendingAction(null);
    }
  }

  const isInitialLoading = loading && counters.length === 0;
  const creating = pendingAction?.name === "create";
  const confirmPending =
    pendingAction?.name === "next" || pendingAction?.name === "reset";
  const isMutating = pendingAction !== null;
  const confirmDescription =
    confirmTarget?.type === "reset"
      ? `确认将 ${confirmTarget.counterName} 重置为 ${confirmTarget.value}？这会立即写入服务端。`
      : `确认获取 ${confirmTarget?.counterName ?? ""} 的下一个值？这会立即推进当前计数。`;

  return (
    <div className="space-y-4">
      <StudioPageHeader
        actions={
          <LoadingButton
            className="h-8 text-xs"
            loading={loading}
            loadingLabel="刷新中..."
            size="sm"
            type="button"
            variant="outline"
            onClick={loadCounters}
          >
            <RefreshCw className="size-3.5" />
            刷新
          </LoadingButton>
        }
        badge={
          <span className="inline-flex h-5 items-center rounded-sm border border-border bg-surface-subtle px-1.5 font-mono text-[11px] tabular-nums text-muted-foreground">
            {counters.length} 项
          </span>
        }
        description="用于账号序列号等自增业务编号的查看、推进与重置"
        title="序号计数器"
      />

      <StudioSectionPanel
        description="注册新的业务计数器名称并设置初始值"
        title="新建计数器"
      >
        <form
          className="grid gap-2.5 sm:grid-cols-[1fr_180px_auto]"
          onSubmit={createCounter}
        >
          <Input
            className="h-8 bg-background font-mono text-xs"
            disabled={isMutating}
            placeholder="计数器名称（如 CODM_ACCOUNT）"
            required
            value={counterName}
            onChange={(event) => setCounterName(event.target.value)}
          />
          <Input
            aria-label="初始值"
            className="h-8 bg-background font-mono text-xs tabular-nums"
            disabled={isMutating}
            min={0}
            type="number"
            value={currentValue}
            onChange={(event) => setCurrentValue(Number(event.target.value))}
          />
          <Button
            className="h-8"
            disabled={isMutating}
            size="sm"
            type="submit"
            variant="brand"
          >
            {creating ? (
              <Spinner className="size-3.5" />
            ) : (
              <Plus className="size-3.5" />
            )}
            创建计数器
          </Button>
        </form>
      </StudioSectionPanel>

      <div className="overflow-hidden rounded-md border border-border bg-card">
        {/* Mobile List */}
        <div className="divide-y divide-border sm:hidden">
          {isInitialLoading ? <MobileCounterSkeletons /> : null}
          {counters.map((counter) => (
            <div className="p-3" key={counter.id}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="break-all text-sm font-medium text-foreground">
                    {counter.displayName ?? counter.counterName}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <Badge
                      className="rounded-sm border-border bg-surface-subtle text-[11px] font-normal text-muted-foreground"
                      variant="outline"
                    >
                      {counter.gameLabel ?? "自定义"}
                    </Badge>
                    <Badge
                      className="rounded-sm border-border bg-surface-subtle text-[11px] font-normal text-muted-foreground"
                      variant="outline"
                    >
                      {counter.purpose ?? "自定义"}
                    </Badge>
                  </div>
                  <div className="mt-1">
                    <CopyableText
                      className="text-[11px] text-muted-foreground"
                      label="计数器名"
                      value={counter.counterName}
                    />
                  </div>
                  <div className="mt-1 font-mono text-[11px] tabular-nums text-muted-foreground">
                    更新 {formatDate(counter.updatedAt)}
                  </div>
                </div>
                <div className="shrink-0 rounded-sm border border-border bg-surface-subtle px-2 py-1 font-mono text-sm font-medium tabular-nums text-brand-accent">
                  {counter.currentValue}
                </div>
              </div>
              <div className="mt-3 grid gap-2 border-t border-border/70 pt-2.5">
                <Input
                  className="h-8 bg-background font-mono text-xs tabular-nums"
                  disabled={isMutating}
                  min={0}
                  type="number"
                  value={resetValues[counter.counterName] ?? 0}
                  onChange={(event) =>
                    setResetValues((current) => ({
                      ...current,
                      [counter.counterName]: Number(event.target.value),
                    }))
                  }
                />
                <div className="grid grid-cols-2 gap-1.5">
                  <Button
                    aria-label={`重置计数器 ${counter.counterName}`}
                    disabled={isMutating}
                    size="sm"
                    title={`重置计数器 ${counter.counterName}`}
                    type="button"
                    variant="outline"
                    onClick={() =>
                      setConfirmTarget({
                        counterName: counter.counterName,
                        type: "reset",
                        value: resetValues[counter.counterName] ?? 0,
                      })
                    }
                  >
                    {isPendingCounterAction(
                      pendingAction,
                      "reset",
                      counter.counterName,
                    ) ? (
                      <Spinner className="size-3.5" />
                    ) : (
                      <RotateCcw className="size-3.5" />
                    )}
                    重置
                  </Button>
                  <Button
                    aria-label={`获取 ${counter.counterName} 的下一个值`}
                    disabled={isMutating}
                    size="sm"
                    title={`获取 ${counter.counterName} 的下一个值`}
                    type="button"
                    variant="secondary"
                    onClick={() =>
                      setConfirmTarget({
                        counterName: counter.counterName,
                        type: "next",
                      })
                    }
                  >
                    {isPendingCounterAction(
                      pendingAction,
                      "next",
                      counter.counterName,
                    ) ? (
                      <Spinner className="size-3.5" />
                    ) : null}
                    下一个
                  </Button>
                </div>
              </div>
            </div>
          ))}
          {!loading && counters.length === 0 ? (
            <StudioEmptyState icon={Hash} title="暂无计数器" />
          ) : null}
          {loading && counters.length > 0 ? (
            <div className="px-4 py-3">
              <LoadingLine label="正在刷新" />
            </div>
          ) : null}
        </div>

        {/* Desktop Table */}
        <div className="hidden sm:block">
          <Table>
            <TableHeader>
              <TableRow className="bg-surface-subtle hover:bg-surface-subtle">
                <TableHead className="h-9 text-[11px] font-medium normal-case">
                  名称
                </TableHead>
                <TableHead className="h-9 text-[11px] font-medium normal-case">
                  游戏
                </TableHead>
                <TableHead className="h-9 text-[11px] font-medium normal-case">
                  用途
                </TableHead>
                <TableHead className="h-9 text-right text-[11px] font-medium normal-case">
                  当前值
                </TableHead>
                <TableHead className="h-9 text-[11px] font-medium normal-case">
                  更新时间
                </TableHead>
                <TableHead className="h-9 text-right text-[11px] font-medium normal-case">
                  操作
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isInitialLoading ? <CounterTableSkeletonRows /> : null}
              {counters.map((counter) => (
                <TableRow
                  className="hover:bg-surface-hover/70"
                  key={counter.id}
                >
                  <TableCell className="py-2">
                    <div className="text-[13px] font-medium text-foreground">
                      {counter.displayName ?? counter.counterName}
                    </div>
                    <CopyableText
                      className="mt-0.5 text-[11px] text-muted-foreground"
                      label="计数器名"
                      value={counter.counterName}
                    />
                  </TableCell>
                  <TableCell className="py-2">
                    <Badge
                      className="rounded-sm border-border bg-surface-subtle text-[11px] font-normal text-muted-foreground"
                      variant="outline"
                    >
                      {counter.gameLabel ?? "自定义"}
                    </Badge>
                  </TableCell>
                  <TableCell className="py-2">
                    <Badge
                      className="rounded-sm border-border bg-surface-subtle text-[11px] font-normal text-muted-foreground"
                      variant="outline"
                    >
                      {counter.purpose ?? "自定义"}
                    </Badge>
                  </TableCell>
                  <TableCell className="py-2 text-right font-mono text-sm font-medium tabular-nums text-brand-accent">
                    {counter.currentValue}
                  </TableCell>
                  <TableCell className="py-2 font-mono text-xs tabular-nums text-muted-foreground">
                    {formatDate(counter.updatedAt)}
                  </TableCell>
                  <TableCell className="py-2">
                    <div className="flex items-center justify-end gap-1.5">
                      <Input
                        aria-label={`设置 ${counter.counterName} 重置值`}
                        className="h-7 w-24 bg-background font-mono text-xs tabular-nums"
                        disabled={isMutating}
                        min={0}
                        type="number"
                        value={resetValues[counter.counterName] ?? 0}
                        onChange={(event) =>
                          setResetValues((current) => ({
                            ...current,
                            [counter.counterName]: Number(event.target.value),
                          }))
                        }
                      />
                      <Button
                        aria-label={`重置计数器 ${counter.counterName}`}
                        disabled={isMutating}
                        size="xs"
                        title={`重置计数器 ${counter.counterName}`}
                        type="button"
                        variant="outline"
                        onClick={() =>
                          setConfirmTarget({
                            counterName: counter.counterName,
                            type: "reset",
                            value: resetValues[counter.counterName] ?? 0,
                          })
                        }
                      >
                        {isPendingCounterAction(
                          pendingAction,
                          "reset",
                          counter.counterName,
                        ) ? (
                          <Spinner className="size-3" />
                        ) : (
                          <RotateCcw className="size-3" />
                        )}
                        重置
                      </Button>
                      <Button
                        aria-label={`获取 ${counter.counterName} 的下一个值`}
                        disabled={isMutating}
                        size="xs"
                        title={`获取 ${counter.counterName} 的下一个值`}
                        type="button"
                        variant="secondary"
                        onClick={() =>
                          setConfirmTarget({
                            counterName: counter.counterName,
                            type: "next",
                          })
                        }
                      >
                        {isPendingCounterAction(
                          pendingAction,
                          "next",
                          counter.counterName,
                        ) ? (
                          <Spinner className="size-3" />
                        ) : null}
                        下一个
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {!loading && counters.length === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={6}>
                    <StudioEmptyState icon={Hash} title="暂无计数器" />
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
          {loading && counters.length > 0 ? (
            <div className="border-t border-border bg-surface-subtle/40 px-4 py-2">
              <LoadingLine label="正在刷新" />
            </div>
          ) : null}
        </div>
      </div>

      <AlertDialog
        open={Boolean(confirmTarget)}
        onOpenChange={(open) => {
          if (!open && !confirmPending) {
            setConfirmTarget(null);
          }
        }}
      >
        <AlertDialogContent className="border-border bg-card">
          <AlertDialogHeader>
            <div className="flex items-center gap-2.5">
              {confirmTarget?.type === "reset" ? (
                <span className="grid size-8 shrink-0 place-items-center rounded-md border border-destructive/30 bg-destructive/10 text-destructive">
                  <AlertTriangle className="size-4" />
                </span>
              ) : null}
              <AlertDialogTitle className="text-base font-medium">
                {confirmTarget?.type === "reset" ? "重置计数器" : "推进计数器"}
              </AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-xs leading-5">
              {confirmDescription}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={confirmPending}>取消</AlertDialogCancel>
            <AlertDialogAction
              className={
                confirmTarget?.type === "reset"
                  ? "bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/30"
                  : undefined
              }
              disabled={confirmPending}
              onClick={(event) => {
                event.preventDefault();
                void confirmCounterAction();
              }}
            >
              {confirmPending ? <Spinner className="size-3.5" /> : null}
              {confirmPending
                ? confirmTarget?.type === "reset"
                  ? "重置中..."
                  : "处理中..."
                : "确认执行"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function isPendingCounterAction(
  pendingAction: CounterPendingAction,
  name: "next" | "reset",
  counterName: string,
) {
  return (
    pendingAction?.name === name && pendingAction.counterName === counterName
  );
}

function LoadingLine({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-xs text-muted-foreground">
      <Spinner className="size-3.5" />
      {label}
    </span>
  );
}

function MobileCounterSkeletons() {
  return Array.from({ length: 3 }).map((_, index) => (
    <div className="p-3" key={index}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-2">
          <Skeleton className="h-4 w-4/5" />
          <Skeleton className="h-3 w-28" />
        </div>
        <Skeleton className="h-7 w-16" />
      </div>
      <div className="mt-3 grid gap-2 border-t border-border/70 pt-2.5">
        <Skeleton className="h-8" />
        <div className="grid grid-cols-2 gap-2">
          <Skeleton className="h-8" />
          <Skeleton className="h-8" />
        </div>
      </div>
    </div>
  ));
}

function CounterTableSkeletonRows() {
  return Array.from({ length: 5 }).map((_, index) => (
    <TableRow key={index}>
      <TableCell className="py-2.5">
        <Skeleton className="h-4 w-48" />
      </TableCell>
      <TableCell className="py-2.5">
        <Skeleton className="h-5 w-16" />
      </TableCell>
      <TableCell className="py-2.5">
        <Skeleton className="h-5 w-16" />
      </TableCell>
      <TableCell className="py-2.5">
        <Skeleton className="ml-auto h-4 w-12" />
      </TableCell>
      <TableCell className="py-2.5">
        <Skeleton className="h-4 w-24" />
      </TableCell>
      <TableCell className="py-2.5">
        <div className="flex justify-end gap-1.5">
          <Skeleton className="h-7 w-24" />
          <Skeleton className="h-7 w-14" />
          <Skeleton className="h-7 w-14" />
        </div>
      </TableCell>
    </TableRow>
  ));
}
