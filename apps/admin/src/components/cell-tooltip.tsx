"use client";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export function CellTooltip({
  text,
  className,
  fallback = "-",
}: {
  text?: string | null;
  className?: string;
  fallback?: string;
}) {
  const value = text?.trim();
  if (!value) {
    return <span className="text-muted-foreground">{fallback}</span>;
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
