"use client";

import type { syncDashboard } from "@wuliuqi/domain";
import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { Icons } from "@/components/icons";
import { AlertModal } from "@/components/modal/alert-modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  formatXianyuConflictValue,
  XIANYU_CONFLICT_FIELDS,
  XIANYU_SYNC_LABELS,
} from "@/features/xianyu/constants";
import { cn } from "@/lib/utils";

export type XianyuConflict = Awaited<
  ReturnType<typeof syncDashboard>
>["conflicts"][number];

type Side = "local" | "remote";

function getDiffFields(conflict: XianyuConflict) {
  const local = conflict.local as Record<string, unknown>;
  const remote = conflict.remote as Record<string, unknown>;
  const fields = XIANYU_CONFLICT_FIELDS.filter(
    (key) => JSON.stringify(local[key]) !== JSON.stringify(remote[key]),
  );
  return fields.length > 0 ? fields : conflict.fields;
}

function renderFieldPreview(row: unknown, field: string) {
  const value = (row as Record<string, unknown>)[field];
  if (field === "images" && Array.isArray(value)) {
    const valid = value.filter(
      (item): item is string =>
        typeof item === "string" && /^https?:\/\//i.test(item),
    );
    if (valid.length === 0) {
      return <span className="text-muted-foreground text-xs">无图片</span>;
    }
    return (
      <div className="space-y-2">
        <div className="text-muted-foreground text-xs">
          共 {valid.length} 张图片
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {valid.slice(0, 8).map((url, idx) => (
            <div
              key={`${url}-${idx}`}
              className="border-border bg-muted relative aspect-square overflow-hidden rounded border"
            >
              <Image
                fill
                alt={`图片 ${idx + 1}`}
                className="object-cover"
                sizes="64px"
                src={url}
                unoptimized
              />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <p className="text-xs leading-relaxed whitespace-pre-wrap break-all">
      {formatXianyuConflictValue(row, field)}
    </p>
  );
}

export function XianyuConflictSheet({
  conflict,
  syncEnabled,
  submitting,
  onClose,
  onResolve,
}: {
  conflict: XianyuConflict | null;
  syncEnabled: boolean;
  submitting: boolean;
  onClose: () => void;
  onResolve: (payload: {
    productId: string;
    version: string;
    choices: Record<string, Side>;
  }) => void;
}) {
  const [choices, setChoices] = useState<Record<string, Side>>({});
  const [confirmOpen, setConfirmOpen] = useState(false);

  const diffFields = useMemo(
    () => (conflict ? getDiffFields(conflict) : []),
    [conflict],
  );

  useEffect(() => {
    if (!conflict) return;
    setChoices(
      Object.fromEntries(conflict.fields.map((field) => [field, "local"])),
    );
    setConfirmOpen(false);
  }, [conflict]);

  function selectAll(side: Side) {
    if (!conflict) return;
    setChoices(
      Object.fromEntries(conflict.fields.map((field) => [field, side])),
    );
  }

  const localCount = diffFields.filter(
    (field) => (choices[field] ?? "local") === "local",
  ).length;
  const remoteCount = diffFields.length - localCount;

  return (
    <>
      <Sheet
        open={Boolean(conflict)}
        onOpenChange={(open) => {
          if (!open && !submitting) onClose();
        }}
      >
        <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl">
          {conflict ? (
            <>
              <SheetHeader className="border-border border-b px-6 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <SheetTitle className="font-mono text-base">
                      冲突裁决 · 管家商品 {conflict.productId}
                    </SheetTitle>
                    <SheetDescription className="mt-1">
                      逐字段选择以「后台数据」或「闲鱼数据」为准，也可一键全选。
                    </SheetDescription>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 pt-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={submitting}
                    onClick={() => selectAll("local")}
                  >
                    全部以后台为准
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={submitting}
                    onClick={() => selectAll("remote")}
                  >
                    全部以闲鱼为准
                  </Button>
                </div>
              </SheetHeader>

              <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
                {diffFields.map((field) => {
                  const selected = choices[field] ?? "local";
                  return (
                    <div key={field} className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium">
                          {XIANYU_SYNC_LABELS[field] ?? field}
                        </span>
                        <Badge variant="outline" className="text-[11px]">
                          当前选用：{selected === "local" ? "后台" : "闲鱼"}
                        </Badge>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {(["local", "remote"] as const).map((side) => {
                          const isSelected = selected === side;
                          return (
                            <button
                              key={side}
                              type="button"
                              disabled={submitting}
                              onClick={() =>
                                setChoices((prev) => ({
                                  ...prev,
                                  [field]: side,
                                }))
                              }
                              className={cn(
                                "border-border bg-card flex flex-col gap-2 rounded-lg border p-3 text-left transition-colors",
                                isSelected
                                  ? "border-primary bg-primary/5 ring-primary/20 ring-1"
                                  : "hover:bg-accent/40",
                              )}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-medium">
                                  {side === "local"
                                    ? "后台数据（覆盖闲鱼）"
                                    : "闲鱼数据（更新后台）"}
                                </span>
                                {isSelected ? (
                                  <Icons.circleCheck className="text-primary size-4 shrink-0" />
                                ) : (
                                  <Icons.circle className="text-muted-foreground/40 size-4 shrink-0" />
                                )}
                              </div>
                              {renderFieldPreview(
                                side === "local"
                                  ? conflict.local
                                  : conflict.remote,
                                field,
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              <SheetFooter className="border-border flex-row items-center justify-between border-t px-6 py-4">
                <span className="text-muted-foreground text-xs">
                  已选：{localCount} 项后台 / {remoteCount} 项闲鱼
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    disabled={submitting}
                    onClick={onClose}
                  >
                    取消
                  </Button>
                  <Button
                    disabled={submitting || !syncEnabled}
                    onClick={() => setConfirmOpen(true)}
                  >
                    提交裁决
                  </Button>
                </div>
              </SheetFooter>
            </>
          ) : null}
        </SheetContent>
      </Sheet>

      <AlertModal
        isOpen={confirmOpen}
        loading={submitting}
        title="确认执行冲突裁决"
        description={`确认对管家商品 ${conflict?.productId ?? ""} 执行裁决（${localCount} 项以后台为准覆盖闲鱼，${remoteCount} 项以闲鱼为准更新后台）？此操作会立即触发双向同步覆盖。`}
        confirmLabel="确认裁决并同步"
        variant="destructive"
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => {
          if (!conflict) return;
          const fullChoices: Record<string, Side> = Object.fromEntries(
            conflict.fields.map((field) => [field, choices[field] ?? "local"]),
          );
          onResolve({
            productId: conflict.productId,
            version: conflict.version,
            choices: fullChoices,
          });
        }}
      />
    </>
  );
}
