"use client";

import {
  EMAIL_BIND_STATUS,
  XIANYU_REMOTE_STATUS,
  XIANYU_REMOTE_STATUS_LABELS,
} from "@wuliuqi/types";
import type { EmailBindStatus } from "@wuliuqi/types";
import type * as React from "react";
import { Badge } from "@/components/ui/badge";
import {
  syncResultLabel,
  XIANYU_DIRECTION_LABELS,
} from "@/features/xianyu/constants";
import { cn } from "@/lib/utils";

export type StatusTone =
  | "success"
  | "info"
  | "warning"
  | "danger"
  | "purple"
  | "neutral";

const DOT_COLORS: Record<StatusTone, string> = {
  success: "bg-emerald-500 dark:bg-emerald-400",
  info: "bg-sky-500 dark:bg-sky-400",
  warning: "bg-amber-500 dark:bg-amber-400",
  danger: "bg-rose-500 dark:bg-rose-400",
  purple: "bg-violet-500 dark:bg-violet-400",
  neutral: "bg-muted-foreground/60",
};

export function StatusBadge({
  tone,
  dot = true,
  className,
  children,
}: {
  tone: StatusTone;
  dot?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Badge variant={tone} className={cn("gap-1.5", className)}>
      {dot ? (
        <span
          aria-hidden="true"
          className={cn("size-1.5 shrink-0 rounded-full", DOT_COLORS[tone])}
        />
      ) : null}
      {children}
    </Badge>
  );
}

export function XianyuRemoteStatusBadge({ status }: { status: number }) {
  const label = XIANYU_REMOTE_STATUS_LABELS[status] ?? `未知状态（${status}）`;
  let tone: StatusTone = "neutral";
  if (status === XIANYU_REMOTE_STATUS.listed) {
    tone = "success";
  } else if (status === XIANYU_REMOTE_STATUS.draft) {
    tone = "info";
  } else if (
    status === XIANYU_REMOTE_STATUS.sold ||
    status === XIANYU_REMOTE_STATUS.soldOut
  ) {
    tone = "warning";
  } else if (status === XIANYU_REMOTE_STATUS.deleted) {
    tone = "danger";
  }
  return <StatusBadge tone={tone}>{label}</StatusBadge>;
}

export function SyncResultBadge({
  result,
  label,
}: {
  result: string;
  label?: string;
}) {
  const normalized = result.toLowerCase();
  let tone: StatusTone = "neutral";
  if (
    normalized === "synced" ||
    normalized === "done" ||
    normalized === "ok" ||
    normalized === "success" ||
    normalized === "approved"
  ) {
    tone = "success";
  } else if (
    normalized === "verifying" ||
    normalized === "queued" ||
    normalized === "running" ||
    normalized === "pending"
  ) {
    tone = "info";
  } else if (
    normalized === "failed" ||
    normalized === "error" ||
    normalized === "rejected" ||
    normalized === "denied"
  ) {
    tone = "danger";
  }
  return (
    <StatusBadge tone={tone}>{label ?? syncResultLabel(result)}</StatusBadge>
  );
}

export function SyncDirectionBadge({ direction }: { direction: string }) {
  const label = XIANYU_DIRECTION_LABELS[direction] ?? direction;
  const tone: StatusTone =
    direction === "in" ? "info" : direction === "out" ? "purple" : "neutral";
  return (
    <StatusBadge tone={tone} dot={false}>
      {label}
    </StatusBadge>
  );
}

export function EnabledStatusBadge({
  enabled,
  enabledLabel = "启用",
  disabledLabel = "停用",
}: {
  enabled: boolean;
  enabledLabel?: string;
  disabledLabel?: string;
}) {
  return (
    <StatusBadge tone={enabled ? "success" : "neutral"}>
      {enabled ? enabledLabel : disabledLabel}
    </StatusBadge>
  );
}

export function EmailStatusBadge({ status }: { status: EmailBindStatus }) {
  if (status === EMAIL_BIND_STATUS.bound) {
    return <StatusBadge tone="success">已绑定</StatusBadge>;
  }
  return <StatusBadge tone="neutral">未绑定</StatusBadge>;
}
