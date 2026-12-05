"use client";

import { Button } from "@wuliuqi/ui/components/button";
import { toast } from "@wuliuqi/ui/components/sonner";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@wuliuqi/ui/components/tooltip";
import { cn } from "@wuliuqi/ui/lib/utils";
import { Check, Copy, Rows2, Rows3, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";

export type TableDensity = "compact" | "comfortable";

export function useTableDensity(storageKey: string) {
  const [density, setDensity] = useState<TableDensity>("compact");

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(storageKey);
      if (stored === "compact" || stored === "comfortable") {
        setDensity(stored);
      }
    } catch {
      // ignore storage errors
    }
  }, [storageKey]);

  const updateDensity = useCallback(
    (next: TableDensity) => {
      setDensity(next);
      try {
        window.localStorage.setItem(storageKey, next);
      } catch {
        // ignore storage errors
      }
    },
    [storageKey],
  );

  return { density, setDensity: updateDensity };
}

export function TableDensityToggle({
  density,
  onChange,
  className,
}: {
  density: TableDensity;
  onChange: (next: TableDensity) => void;
  className?: string;
}) {
  return (
    <div
      aria-label="表格密度"
      className={cn(
        "inline-flex h-8 items-center rounded-md border border-border bg-surface-subtle p-0.5",
        className,
      )}
      role="group"
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            aria-label="紧凑行高"
            aria-pressed={density === "compact"}
            className={cn(
              "inline-flex h-6.5 items-center gap-1 rounded-sm px-2 text-xs font-medium transition-colors",
              density === "compact"
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
            type="button"
            onClick={() => onChange("compact")}
          >
            <Rows3 className="size-3.5" />
            <span className="hidden xl:inline">紧凑</span>
          </button>
        </TooltipTrigger>
        <TooltipContent>紧凑密度</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            aria-label="标准行高"
            aria-pressed={density === "comfortable"}
            className={cn(
              "inline-flex h-6.5 items-center gap-1 rounded-sm px-2 text-xs font-medium transition-colors",
              density === "comfortable"
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
            type="button"
            onClick={() => onChange("comfortable")}
          >
            <Rows2 className="size-3.5" />
            <span className="hidden xl:inline">标准</span>
          </button>
        </TooltipTrigger>
        <TooltipContent>标准密度</TooltipContent>
      </Tooltip>
    </div>
  );
}

export function StudioPageHeader({
  title,
  description,
  badge,
  actions,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  badge?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-medium tracking-tight text-foreground">
            {title}
          </h1>
          {badge}
        </div>
        {description ? (
          <p className="text-xs leading-5 text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {actions}
        </div>
      ) : null}
    </div>
  );
}

export function StudioSectionPanel({
  title,
  description,
  actions,
  children,
  className,
  bodyClassName,
}: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section
      className={cn(
        "overflow-hidden rounded-md border border-border bg-card",
        className,
      )}
    >
      {title || actions ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-subtle/40 px-4 py-2.5">
          <div className="min-w-0">
            {title ? (
              <h2 className="text-sm font-medium text-foreground">{title}</h2>
            ) : null}
            {description ? (
              <p className="mt-0.5 text-xs text-muted-foreground">
                {description}
              </p>
            ) : null}
          </div>
          {actions ? (
            <div className="flex shrink-0 items-center gap-2">{actions}</div>
          ) : null}
        </div>
      ) : null}
      <div className={cn("p-4", bodyClassName)}>{children}</div>
    </section>
  );
}

export function StudioEmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-2 px-6 py-12 text-center",
        className,
      )}
    >
      {Icon ? (
        <span className="grid size-10 place-items-center rounded-md border border-border bg-surface-subtle text-muted-foreground">
          <Icon className="size-4" />
        </span>
      ) : null}
      <div className="space-y-1">
        <p className="text-sm font-medium text-foreground">{title}</p>
        {description ? (
          <p className="max-w-sm text-xs text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export function CopyableText({
  value,
  label,
  className,
  mono = true,
  displayText,
}: {
  value: string;
  label?: string;
  className?: string;
  mono?: boolean;
  displayText?: ReactNode;
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopy(event: React.MouseEvent) {
    event.stopPropagation();
    if (!value) {
      return;
    }

    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success(label ? `已复制${label}` : "已复制到剪贴板");
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      toast.error("复制失败，请手动复制");
    }
  }

  return (
    <span className={cn("group/copy inline-flex min-w-0 items-center gap-1", className)}>
      <span
        className={cn(
          "min-w-0 truncate",
          mono && "font-mono tabular-nums",
        )}
      >
        {displayText ?? value}
      </span>
      {value ? (
        <Button
          aria-label={label ? `复制${label}` : "复制"}
          className={cn(
            "size-5 shrink-0 rounded-sm p-0 text-muted-foreground opacity-0 transition-opacity group-hover/copy:opacity-100 focus-visible:opacity-100 hover:bg-surface-hover hover:text-foreground",
            copied && "text-brand-accent opacity-100",
          )}
          size="icon-sm"
          title={copied ? "已复制" : `复制${label ?? ""}`}
          type="button"
          variant="ghost"
          onClick={handleCopy}
        >
          {copied ? (
            <Check className="size-3" />
          ) : (
            <Copy className="size-3" />
          )}
        </Button>
      ) : null}
    </span>
  );
}

export function StudioSegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className,
}: {
  options: Array<{ value: T; label: string; icon?: LucideIcon; count?: number }>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  className?: string;
}) {
  return (
    <div
      aria-label={ariaLabel}
      className={cn(
        "inline-flex h-8 items-center rounded-md border border-border bg-surface-subtle p-0.5",
        className,
      )}
      role="tablist"
    >
      {options.map((option) => {
        const active = option.value === value;
        const Icon = option.icon;

        return (
          <button
            aria-selected={active}
            className={cn(
              "inline-flex h-6.5 items-center gap-1.5 rounded-sm px-2.5 text-xs font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
            key={option.value}
            role="tab"
            type="button"
            onClick={() => onChange(option.value)}
          >
            {Icon ? <Icon className="size-3.5" /> : null}
            <span>{option.label}</span>
            {typeof option.count === "number" ? (
              <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                {option.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
