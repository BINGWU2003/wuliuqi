"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { HelpTooltip } from "@/components/help-tooltip";
import { Icons } from "@/components/icons";
import { StatusBadge } from "@/components/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FieldError, RequiredMark } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  bulkUpdateAccounts,
  enrichSingleProduct,
  fetchBatchEnrichTargets,
  type BatchEnrichScope,
  type BatchEnrichTarget,
  type ProductEnrichResult,
} from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";

type ScopeOption = BatchEnrichScope | "selected";

type ItemRunState =
  | { state: "pending"; target: BatchEnrichTarget }
  | { state: "running"; target: BatchEnrichTarget }
  | {
      state: "done";
      target: BatchEnrichTarget;
      result: ProductEnrichResult;
      ignoredNow?: boolean;
    }
  | { state: "error"; target: BatchEnrichTarget; error: string };

const CONCURRENCY = 3;
function EnrichOption({
  label,
  help,
  checked,
  onCheckedChange,
}: {
  label: string;
  help: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 p-3.5">
      <div className="flex items-center gap-1 text-sm font-medium">
        {label}
        <HelpTooltip label={label}>{help}</HelpTooltip>
      </div>
      <Switch
        aria-label={label}
        checked={checked}
        onCheckedChange={onCheckedChange}
      />
    </div>
  );
}

export interface BatchEnrichDialogProps {
  open: boolean;
  initialScope?: ScopeOption;
  initialAutoShowInShop?: boolean;
  selectedItems: BatchEnrichTarget[];
  onClose: () => void;
  onCompleted: () => void;
}

export function BatchEnrichDialog({
  open,
  initialScope = "pending_shop",
  initialAutoShowInShop = true,
  selectedItems,
  onClose,
  onCompleted,
}: BatchEnrichDialogProps) {
  const [scopeTouched, setScopeTouched] = useState(false);
  const [scope, setScope] = useState<ScopeOption>(initialScope);
  const [useAi, setUseAi] = useState(true);
  const [autoShowInShop, setAutoShowInShop] = useState(initialAutoShowInShop);
  const [requireAttributes, setRequireAttributes] = useState(true);
  const [preserveExisting, setPreserveExisting] = useState(true);

  const [phase, setPhase] = useState<"config" | "running" | "done">("config");
  const [itemsState, setItemsState] = useState<ItemRunState[]>([]);
  const [ignoringIds, setIgnoringIds] = useState<Record<number, boolean>>({});
  const abortRef = useRef(false);
  const hasMutatedRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    setScopeTouched(false);
    setScope(
      initialScope === "selected" && selectedItems.length === 0
        ? "pending_shop"
        : initialScope,
    );
    setAutoShowInShop(initialAutoShowInShop);
    setUseAi(true);
    setRequireAttributes(true);
    setPreserveExisting(true);
    setPhase("config");
    setItemsState([]);
    setIgnoringIds({});
    abortRef.current = false;
    hasMutatedRef.current = false;
  }, [open, initialScope, initialAutoShowInShop, selectedItems.length]);

  const targetsQuery = useQuery({
    queryKey: ["accounts", "batch-enrich-targets", scope],
    queryFn: () => fetchBatchEnrichTargets(scope as BatchEnrichScope),
    enabled: open && phase === "config" && scope !== "selected",
  });

  const activeTargets = useMemo<BatchEnrichTarget[]>(() => {
    if (scope === "selected") return selectedItems;
    return targetsQuery.data?.items ?? [];
  }, [scope, selectedItems, targetsQuery.data?.items]);

  const emptyScope =
    scopeTouched &&
    activeTargets.length === 0 &&
    (scope === "selected" || targetsQuery.isSuccess);
  const scopeItems = useMemo(() => {
    const list: Array<{ value: ScopeOption; label: string }> = [];
    if (selectedItems.length > 0) {
      list.push({
        value: "selected",
        label: `当前勾选的商品（${selectedItems.length} 件）`,
      });
    }
    list.push(
      { value: "pending_shop", label: "全部待上架前台的在售商品" },
      { value: "missing_attrs", label: "全部未填属性的在售商品" },
      { value: "all_listed", label: "全部在售商品" },
    );
    return list;
  }, [selectedItems.length]);

  const summary = useMemo(() => {
    let completed = 0;
    let turnedOnShop = 0;
    let updatedAttrs = 0;
    let skipped = 0;
    let failed = 0;
    for (const row of itemsState) {
      if (row.state === "done") {
        completed += 1;
        if (row.result.turnedOnShop) turnedOnShop += 1;
        else if (row.result.status === "updated") updatedAttrs += 1;
        else skipped += 1;
      } else if (row.state === "error") {
        completed += 1;
        failed += 1;
      }
    }
    return {
      total: itemsState.length,
      completed,
      turnedOnShop,
      updatedAttrs,
      skipped,
      failed,
    };
  }, [itemsState]);

  async function runQueue(targets: BatchEnrichTarget[]) {
    if (targets.length === 0) return;
    abortRef.current = false;
    setPhase("running");
    setItemsState(targets.map((target) => ({ state: "pending", target })));

    let cursor = 0;
    const worker = async () => {
      while (!abortRef.current) {
        const index = cursor;
        cursor += 1;
        if (index >= targets.length) break;
        const target = targets[index]!;

        setItemsState((prev) =>
          prev.map((row, i) =>
            i === index ? { state: "running", target } : row,
          ),
        );

        try {
          const result = await enrichSingleProduct({
            accountId: target.id,
            useAi,
            autoShowInShop,
            requireAttributes,
            overwriteAttributes: !preserveExisting,
          });
          if (result.status === "updated") {
            hasMutatedRef.current = true;
          }
          setItemsState((prev) =>
            prev.map((row, i) =>
              i === index ? { state: "done", target, result } : row,
            ),
          );
        } catch (err) {
          setItemsState((prev) =>
            prev.map((row, i) =>
              i === index
                ? {
                    state: "error",
                    target,
                    error: errorMessage(err, "处理失败"),
                  }
                : row,
            ),
          );
        }
      }
    };

    const workerCount = Math.min(CONCURRENCY, targets.length);
    await Promise.all(Array.from({ length: workerCount }, () => worker()));
    setPhase("done");
    if (hasMutatedRef.current) {
      onCompleted();
    }
  }

  async function handleRetryFailed() {
    const failedTargets = itemsState
      .filter((row) => row.state === "error")
      .map((row) => row.target);
    if (failedTargets.length === 0) return;
    await runQueue(failedTargets);
  }

  async function handleQuickIgnore(accountId: number) {
    setIgnoringIds((prev) => ({ ...prev, [accountId]: true }));
    try {
      await bulkUpdateAccounts([accountId], "ignore");
      hasMutatedRef.current = true;
      setItemsState((prev) =>
        prev.map((row) =>
          row.state === "done" && row.target.id === accountId
            ? { ...row, ignoredNow: true }
            : row,
        ),
      );
      toast.success("已移入忽略列表");
    } catch (err) {
      toast.error(errorMessage(err, "忽略失败"));
    } finally {
      setIgnoringIds((prev) => ({ ...prev, [accountId]: false }));
    }
  }

  function handleRequestClose() {
    if (phase === "running") {
      abortRef.current = true;
      toast.info("正在停止剩余任务…");
      return;
    }
    if (hasMutatedRef.current) {
      onCompleted();
    }
    onClose();
  }

  const percent =
    summary.total > 0
      ? Math.round((summary.completed / summary.total) * 100)
      : 0;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => (!next ? handleRequestClose() : undefined)}
    >
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <DialogHeader className="border-border shrink-0 border-b px-6 py-4">
          <DialogTitle className="flex items-center gap-2">
            <Icons.sparkles className="text-primary size-4" />
            批量 AI 属性提取与前台展示
          </DialogTitle>
          <DialogDescription>
            所有修改仅保存在本地，不影响闲鱼端商品。
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          {phase === "config" ? (
            <>
              <div className="space-y-1.5">
                <div className="flex items-center gap-1 text-sm font-medium">
                  处理范围
                  <RequiredMark />
                  <HelpTooltip label="处理范围">{`最多同时处理 ${CONCURRENCY} 件商品，可随时中止。`}</HelpTooltip>
                </div>
                <Select
                  items={scopeItems}
                  value={scope}
                  onValueChange={(value) =>
                    setScope((value ?? "pending_shop") as ScopeOption)
                  }
                >
                  <SelectTrigger
                    aria-required
                    aria-invalid={emptyScope}
                    aria-describedby={emptyScope ? "scope-error" : undefined}
                    onBlur={() => setScopeTouched(true)}
                    aria-label="处理范围"
                    className="w-full"
                  >
                    <SelectValue placeholder="选择处理范围" />
                  </SelectTrigger>
                  <SelectContent>
                    {scopeItems.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {emptyScope && (
                  <FieldError id="scope-error">
                    该范围内没有可处理的商品，请选择其他范围
                  </FieldError>
                )}
                {scope !== "selected" && targetsQuery.isError && (
                  <FieldError>加载处理范围失败，请重试</FieldError>
                )}
                <div className="text-muted-foreground text-xs">
                  {scope !== "selected" && targetsQuery.isLoading ? (
                    <Skeleton className="mt-1 h-4 w-40" />
                  ) : (
                    <>
                      预计处理{" "}
                      <span className="text-foreground font-mono font-medium">
                        {activeTargets.length}
                      </span>{" "}
                      件商品
                    </>
                  )}
                </div>
              </div>

              <div className="border-border divide-border divide-y rounded-lg border">
                <EnrichOption
                  label="AI 辅助提取"
                  help="先用内置规则提取属性，再由 AI 根据商品标题和描述补齐缺失项。"
                  checked={useAi}
                  onCheckedChange={setUseAi}
                />
                <EnrichOption
                  label="自动开启前台展示"
                  help="符合条件的在售商品会在前台展示，并自动分配序列号。"
                  checked={autoShowInShop}
                  onCheckedChange={setAutoShowInShop}
                />
                {autoShowInShop && (
                  <EnrichOption
                    label="防止杂项上架"
                    help="处理后至少有 1 项游戏属性才会自动上架，已有属性也计入。"
                    checked={requireAttributes}
                    onCheckedChange={setRequireAttributes}
                  />
                )}
                <EnrichOption
                  label="不覆盖已有属性"
                  help="仅补齐缺失的属性，保留已有值，包括手动填写的内容。"
                  checked={preserveExisting}
                  onCheckedChange={setPreserveExisting}
                />
              </div>
            </>
          ) : (
            <>
              <div className="border-border bg-muted/30 space-y-2.5 rounded-lg border p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium">
                    {phase === "running"
                      ? `处理中 ${summary.completed} / ${summary.total}（${percent}%）`
                      : `执行结束 ${summary.completed} / ${summary.total}`}
                  </span>
                  <div className="flex flex-wrap items-center gap-2 tabular-nums">
                    <StatusBadge tone="success">
                      已上架前台 {summary.turnedOnShop}
                    </StatusBadge>
                    <StatusBadge tone="info">
                      更新属性 {summary.updatedAttrs}
                    </StatusBadge>
                    <StatusBadge tone="neutral">
                      跳过 {summary.skipped}
                    </StatusBadge>
                    {summary.failed > 0 ? (
                      <StatusBadge tone="danger">
                        失败 {summary.failed}
                      </StatusBadge>
                    ) : null}
                  </div>
                </div>
                <div className="bg-muted h-2 w-full overflow-hidden rounded-full">
                  <div
                    className="bg-primary h-full transition-all duration-300"
                    style={{ width: `${percent}%` }}
                  />
                </div>
              </div>

              <div className="border-border divide-border max-h-80 divide-y overflow-y-auto rounded-lg border text-xs">
                {itemsState.map((row) => (
                  <div
                    key={row.target.id}
                    className="flex items-start justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-medium">
                          {row.target.title}
                        </span>
                        {row.state === "done" && row.result.serialNumber ? (
                          <Badge
                            variant="outline"
                            className="h-5 font-mono text-[11px]"
                          >
                            {row.result.serialNumber}
                          </Badge>
                        ) : null}
                      </div>

                      {row.state === "done" &&
                      row.result.extractedLabels.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {row.result.extractedLabels.map((label) => (
                            <Badge
                              key={label}
                              variant="secondary"
                              className="h-5 px-1.5 text-[11px] font-normal"
                            >
                              {label}
                            </Badge>
                          ))}
                        </div>
                      ) : null}

                      {row.state === "done" && row.result.skippedReason ? (
                        <p className="text-muted-foreground">
                          {row.result.skippedReason}
                        </p>
                      ) : null}

                      {row.state === "error" ? (
                        <p className="text-destructive">{row.error}</p>
                      ) : null}
                    </div>

                    <div className="flex shrink-0 items-center gap-2 pt-0.5">
                      {row.state === "pending" ? (
                        <span className="text-muted-foreground">排队中</span>
                      ) : row.state === "running" ? (
                        <span className="text-primary inline-flex items-center gap-1">
                          <Icons.spinner className="size-3.5 animate-spin" />
                          提取中
                        </span>
                      ) : row.state === "error" ? (
                        <StatusBadge tone="danger">失败</StatusBadge>
                      ) : row.ignoredNow ? (
                        <StatusBadge tone="neutral">已忽略</StatusBadge>
                      ) : row.result.turnedOnShop ? (
                        <StatusBadge tone="success">已上架前台</StatusBadge>
                      ) : row.result.status === "updated" ? (
                        <StatusBadge tone="info">已更新属性</StatusBadge>
                      ) : (
                        <>
                          <StatusBadge tone="neutral">跳过</StatusBadge>
                          {row.result.totalAttributeCount === 0 ? (
                            <Button
                              variant="ghost"
                              type="button"
                              disabled={ignoringIds[row.target.id]}
                              className="h-auto p-0 hover:bg-transparent dark:hover:bg-transparent text-muted-foreground hover:text-destructive inline-flex cursor-pointer items-center gap-1 text-xs font-medium whitespace-nowrap transition-colors disabled:opacity-40"
                              onClick={() =>
                                void handleQuickIgnore(row.target.id)
                              }
                            >
                              <Icons.ban className="size-3.5" />
                              忽略杂项
                            </Button>
                          ) : null}
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <DialogFooter className="border-border bg-popover mx-0 mb-0 shrink-0 border-t px-6 py-4">
          {phase === "config" ? (
            <>
              <Button variant="outline" onClick={onClose}>
                取消
              </Button>
              <Button
                disabled={
                  activeTargets.length === 0 ||
                  (scope !== "selected" && targetsQuery.isLoading)
                }
                onClick={() => void runQueue(activeTargets)}
              >
                <Icons.sparkles className="size-4" />
                开始执行（{activeTargets.length} 件）
              </Button>
            </>
          ) : phase === "running" ? (
            <Button
              variant="destructive"
              onClick={() => {
                abortRef.current = true;
                toast.info("将在当前请求完成后停止剩余任务");
              }}
            >
              <Icons.ban className="size-4" />
              停止剩余任务
            </Button>
          ) : (
            <>
              {summary.failed > 0 ? (
                <Button
                  variant="outline"
                  onClick={() => void handleRetryFailed()}
                >
                  <Icons.refresh className="size-4" />
                  重试失败项（{summary.failed}）
                </Button>
              ) : null}
              <Button onClick={handleRequestClose}>完成并关闭</Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
