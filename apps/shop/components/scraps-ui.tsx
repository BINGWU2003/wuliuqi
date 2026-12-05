import { cn } from "@wuliuqi/ui/lib/utils";
import type { ButtonHTMLAttributes, ReactNode } from "react";

export type ScrapsButtonVariant =
  | "primary"
  | "secondary"
  | "ghost"
  | "danger"
  | "link";

export type ScrapsButtonSize = "xs" | "sm" | "md" | "lg" | "icon" | "icon-sm";

const buttonVariantClasses: Record<ScrapsButtonVariant, string> = {
  primary: "scraps-chonk-primary font-semibold",
  secondary: "scraps-chonk-secondary font-medium",
  ghost:
    "border border-transparent bg-transparent text-foreground hover:bg-accent active:bg-accent/80 transition-colors",
  danger: "scraps-chonk-danger font-semibold",
  link: "border-transparent bg-transparent text-accent-content underline-offset-4 hover:underline",
};

const buttonSizeClasses: Record<ScrapsButtonSize, string> = {
  xs: "h-7 px-2 text-xs gap-1 rounded-[5px]",
  sm: "h-8 px-2.5 text-xs gap-1.5 rounded-md",
  md: "h-9 px-3.5 text-sm gap-1.5 rounded-md",
  lg: "h-10 px-4 text-sm gap-2 rounded-md",
  icon: "size-9 rounded-md",
  "icon-sm": "size-8 rounded-md",
};

export function scrapsButtonClassName({
  className,
  size = "md",
  variant = "secondary",
}: {
  className?: string;
  size?: ScrapsButtonSize;
  variant?: ScrapsButtonVariant;
} = {}) {
  return cn(
    "inline-flex shrink-0 cursor-pointer items-center justify-center whitespace-nowrap select-none outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
    buttonVariantClasses[variant],
    buttonSizeClasses[size],
    className,
  );
}

export interface ScrapsButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  size?: ScrapsButtonSize;
  variant?: ScrapsButtonVariant;
}

export function ScrapsButton({
  className,
  size = "md",
  type = "button",
  variant = "secondary",
  ...props
}: ScrapsButtonProps) {
  return (
    <button
      className={scrapsButtonClassName({ className, size, variant })}
      type={type}
      {...props}
    />
  );
}

export type ScrapsBadgeTone =
  | "neutral"
  | "accent"
  | "promotion"
  | "success"
  | "warning"
  | "danger"
  | "codm"
  | "sanguosha";

const badgeToneClasses: Record<ScrapsBadgeTone, string> = {
  neutral: "border-border bg-secondary text-secondary-foreground",
  accent: "border-info-border bg-info-muted text-accent-content",
  promotion:
    "border-promotion/40 bg-promotion-muted text-promotion-content",
  success: "border-success-border bg-success-muted text-success-content",
  warning: "border-warning-border bg-warning-muted text-warning-content",
  danger: "border-danger-border bg-danger-muted text-danger-content",
  codm: "border-info-border bg-info-muted text-accent-content",
  sanguosha: "border-promotion/40 bg-promotion-muted text-promotion-content",
};

export function ScrapsBadge({
  children,
  className,
  mono = false,
  tone = "neutral",
}: {
  children: ReactNode;
  className?: string;
  mono?: boolean;
  tone?: ScrapsBadgeTone;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-[5px] border px-1.5 py-0.5 text-[11px] font-medium leading-4 whitespace-nowrap",
        mono && "font-mono tabular-nums",
        badgeToneClasses[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export type ScrapsCalloutTone =
  | "info"
  | "warning"
  | "success"
  | "danger"
  | "promotion";

const calloutClasses: Record<
  ScrapsCalloutTone,
  { container: string; rail: string; title: string }
> = {
  info: {
    container: "border-info-border bg-info-muted",
    rail: "bg-primary",
    title: "text-accent-content",
  },
  warning: {
    container: "border-warning-border bg-warning-muted",
    rail: "bg-warning-vibrant",
    title: "text-warning-content",
  },
  success: {
    container: "border-success-border bg-success-muted",
    rail: "bg-success-vibrant",
    title: "text-success-content",
  },
  danger: {
    container: "border-danger-border bg-danger-muted",
    rail: "bg-danger-vibrant",
    title: "text-danger-content",
  },
  promotion: {
    container: "border-promotion/40 bg-promotion-muted",
    rail: "bg-promotion",
    title: "text-promotion-content",
  },
};

export function ScrapsCallout({
  children,
  className,
  icon,
  title,
  tone = "info",
}: {
  children: ReactNode;
  className?: string;
  icon?: ReactNode;
  title?: string;
  tone?: ScrapsCalloutTone;
}) {
  const styles = calloutClasses[tone];

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-md border py-3 pl-3.5 pr-3.5 text-sm",
        styles.container,
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn("absolute inset-y-0 left-0 w-1", styles.rail)}
      />
      {title ? (
        <div
          className={cn(
            "mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide",
            styles.title,
          )}
        >
          {icon}
          {title}
        </div>
      ) : null}
      <div className="leading-6 text-foreground/90">{children}</div>
    </div>
  );
}

export function ScrapsHotkey({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <kbd className={cn("scraps-hotkey", className)}>{children}</kbd>;
}

export function ScrapsKpiCard({
  accent = false,
  className,
  icon,
  label,
  mono = true,
  sublabel,
  value,
}: {
  accent?: boolean;
  className?: string;
  icon?: ReactNode;
  label: string;
  mono?: boolean;
  sublabel?: string;
  value: string;
}) {
  return (
    <div
      className={cn(
        "min-w-0 rounded-md border border-border bg-surface px-3 py-2.5 shadow-[var(--shadow-low)]",
        className,
      )}
    >
      <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {icon}
        <span className="truncate">{label}</span>
      </div>
      <div
        className={cn(
          "mt-1 truncate text-base font-bold text-foreground",
          mono && "font-mono tabular-nums",
          accent && "text-price",
        )}
      >
        {value}
      </div>
      {sublabel ? (
        <div className="mt-0.5 truncate text-[11px] text-muted-foreground">
          {sublabel}
        </div>
      ) : null}
    </div>
  );
}

export function ScrapsStatusDot({
  tone = "success",
}: {
  tone?: "success" | "accent" | "warning" | "danger" | "neutral";
}) {
  const dotClass = {
    success: "bg-success-vibrant shadow-[0_0_0_3px_var(--success-muted)]",
    accent: "bg-primary shadow-[0_0_0_3px_var(--info-muted)]",
    warning: "bg-warning-vibrant shadow-[0_0_0_3px_var(--warning-muted)]",
    danger: "bg-danger-vibrant shadow-[0_0_0_3px_var(--danger-muted)]",
    neutral: "bg-muted-foreground/60",
  }[tone];

  return (
    <span
      aria-hidden="true"
      className={cn("inline-block size-2 shrink-0 rounded-full", dotClass)}
    />
  );
}
