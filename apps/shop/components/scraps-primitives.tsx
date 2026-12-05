"use client";

import { toast } from "@wuliuqi/ui/components/sonner";
import { cn } from "@wuliuqi/ui/lib/utils";
import { Check, Copy, X } from "lucide-react";
import type { MouseEvent, ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { copyTextToClipboard } from "@/lib/clipboard";

export {
  ScrapsBadge,
  ScrapsButton,
  scrapsButtonClassName,
  ScrapsCallout,
  ScrapsHotkey,
  ScrapsKpiCard,
  ScrapsStatusDot,
  type ScrapsBadgeTone,
  type ScrapsButtonProps,
  type ScrapsButtonSize,
  type ScrapsButtonVariant,
  type ScrapsCalloutTone,
} from "@/components/scraps-ui";

export function ScrapsChip({
  label,
  onRemove,
  value,
}: {
  label: string;
  onRemove: () => void;
  value: string;
}) {
  return (
    <span className="inline-flex h-7 items-center gap-1 rounded-[5px] border border-border-strong bg-surface pl-2 pr-1 text-xs shadow-[0_1px_0_0_var(--chonk-neutral)]">
      <span className="text-muted-foreground">{label}:</span>
      <span className="font-medium text-foreground">{value}</span>
      <button
        aria-label={`移除筛选 ${label}: ${value}`}
        className="ml-0.5 grid size-4 cursor-pointer place-items-center rounded-[3px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        title={`移除 ${label}`}
        type="button"
        onClick={onRemove}
      >
        <X size={12} />
      </button>
    </span>
  );
}

export function CopySerialButton({
  className,
  compact = false,
  serialNumber,
}: {
  className?: string;
  compact?: boolean;
  serialNumber: string;
}) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  async function handleCopy(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.stopPropagation();

    const ok = await copyTextToClipboard(serialNumber);

    if (ok) {
      setCopied(true);
      toast.success(`已复制账号编号 ${serialNumber}`);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => setCopied(false), 1600);
    } else {
      toast.error("复制失败，请手动复制编号");
    }
  }

  return (
    <button
      aria-label={`复制账号编号 ${serialNumber}`}
      className={cn(
        "inline-flex cursor-pointer items-center gap-1 rounded-[5px] border border-border bg-secondary/80 font-mono text-muted-foreground tabular-nums transition-colors hover:border-border-strong hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        compact ? "h-5 px-1.5 text-[11px]" : "h-6 px-2 text-xs",
        copied &&
          "border-success-border bg-success-muted text-success-content hover:text-success-content",
        className,
      )}
      title={`点击复制编号：${serialNumber}`}
      type="button"
      onClick={(event) => void handleCopy(event)}
    >
      <span className="truncate">{serialNumber}</span>
      {copied ? (
        <Check className="shrink-0" size={compact ? 11 : 12} />
      ) : (
        <Copy className="shrink-0 opacity-70" size={compact ? 11 : 12} />
      )}
    </button>
  );
}

export function ScrapsSegmentedControl<T extends string>({
  ariaLabel,
  className,
  onChange,
  options,
  value,
}: {
  ariaLabel: string;
  className?: string;
  onChange: (value: T) => void;
  options: ReadonlyArray<{
    icon?: ReactNode;
    label: string;
    value: T;
  }>;
  value: T;
}) {
  return (
    <div
      aria-label={ariaLabel}
      className={cn(
        "inline-flex items-center rounded-md border border-border-strong bg-secondary p-0.5 shadow-[inset_0_1px_0_0_var(--input-shadow)]",
        className,
      )}
      role="radiogroup"
    >
      {options.map((option) => {
        const active = option.value === value;

        return (
          <button
            key={option.value}
            aria-checked={active}
            className={cn(
              "inline-flex h-7 cursor-pointer items-center justify-center gap-1.5 rounded-[5px] px-2.5 text-xs font-medium whitespace-nowrap transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active
                ? "border border-border-strong bg-surface text-foreground shadow-[0_1px_0_0_var(--chonk-neutral)]"
                : "border border-transparent text-muted-foreground hover:text-foreground",
            )}
            role="radio"
            type="button"
            onClick={() => onChange(option.value)}
          >
            {option.icon}
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
