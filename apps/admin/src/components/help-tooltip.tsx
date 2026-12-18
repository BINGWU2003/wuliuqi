"use client";

import { Icons } from "@/components/icons";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

export function HelpTooltip({
  label,
  children,
}: {
  label: string;
  children: string;
}) {
  const title = `${label}说明`;
  return (
    <Popover>
      <PopoverTrigger
        type="button"
        openOnHover
        aria-label={title}
        className="text-muted-foreground/70 hover:text-foreground focus-visible:text-foreground focus-visible:ring-ring/50 data-popup-open:text-foreground inline-flex size-5 shrink-0 items-center justify-center rounded-full transition-colors focus-visible:ring-2 focus-visible:outline-none pointer-coarse:size-6"
      >
        <Icons.help className="size-3.5" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent
        side="top"
        aria-label={title}
        className="w-fit max-w-[min(18rem,var(--available-width))] text-xs leading-relaxed"
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}
