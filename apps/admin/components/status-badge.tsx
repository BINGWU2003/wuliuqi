import {
  ACCOUNT_STATUS,
  ACCOUNT_STATUS_LABELS,
  EMAIL_BIND_STATUS,
  EMAIL_BIND_STATUS_LABELS,
} from "@wuliuqi/types";
import type { AccountStatus, EmailBindStatus } from "@wuliuqi/types";
import { cn } from "@wuliuqi/ui/lib/utils";
import type { ReactNode } from "react";

type StatusTone = "emerald" | "amber" | "sky" | "red" | "neutral";

const TONE_CLASSES: Record<StatusTone, { badge: string; dot: string }> = {
  emerald: {
    badge:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-300",
    dot: "bg-emerald-500 dark:bg-emerald-400",
  },
  amber: {
    badge:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-300",
    dot: "bg-amber-500 dark:bg-amber-400",
  },
  sky: {
    badge:
      "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:border-sky-400/30 dark:bg-sky-400/10 dark:text-sky-300",
    dot: "bg-sky-500 dark:bg-sky-400",
  },
  red: {
    badge:
      "border-red-500/30 bg-red-500/10 text-red-700 dark:border-red-400/30 dark:bg-red-400/10 dark:text-red-300",
    dot: "bg-red-500 dark:bg-red-400",
  },
  neutral: {
    badge:
      "border-border bg-surface-subtle text-muted-foreground",
    dot: "bg-muted-foreground/70",
  },
};

export function StudioStatusBadge({
  tone,
  children,
  className,
}: {
  tone: StatusTone;
  children: ReactNode;
  className?: string;
}) {
  const styles = TONE_CLASSES[tone];

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] leading-4 font-medium whitespace-nowrap",
        styles.badge,
        className,
      )}
    >
      <span className={cn("size-1.5 shrink-0 rounded-full", styles.dot)} />
      <span>{children}</span>
    </span>
  );
}

export function AccountStatusBadge({ status }: { status: AccountStatus }) {
  if (status === ACCOUNT_STATUS.listed) {
    return <StudioStatusBadge tone="emerald">上架</StudioStatusBadge>;
  }

  if (status === ACCOUNT_STATUS.sold) {
    return (
      <StudioStatusBadge tone="amber">
        {ACCOUNT_STATUS_LABELS[ACCOUNT_STATUS.sold]}
      </StudioStatusBadge>
    );
  }

  return <StudioStatusBadge tone="neutral">下架</StudioStatusBadge>;
}

export function EmailBindStatusBadge({
  bindStatus,
}: {
  bindStatus: EmailBindStatus;
}) {
  return bindStatus === EMAIL_BIND_STATUS.bound ? (
    <StudioStatusBadge tone="sky">
      {EMAIL_BIND_STATUS_LABELS[EMAIL_BIND_STATUS.bound]}
    </StudioStatusBadge>
  ) : (
    <StudioStatusBadge tone="neutral">
      {EMAIL_BIND_STATUS_LABELS[EMAIL_BIND_STATUS.unbound]}
    </StudioStatusBadge>
  );
}
