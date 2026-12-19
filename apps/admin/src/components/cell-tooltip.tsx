"use client";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { EMPTY_VALUE } from "@/lib/format";
import { cn } from "@/lib/utils";

export function CellTooltip({
  text,
  className,
  fallback = EMPTY_VALUE,
}: {
  text?: string | null;
  className?: string;
  fallback?: string;
}) {
  const value = text?.trim();
  if (!value) {
    return (
      <span className={cn(className, "text-muted-foreground")}>{fallback}</span>
    );
  }

  return (
    <Tooltip>
      <TooltipTrigger
        render={<span className={cn("block truncate", className)} />}
      >
        {value}
      </TooltipTrigger>
      <TooltipContent className="max-w-sm break-all">{value}</TooltipContent>
    </Tooltip>
  );
}
