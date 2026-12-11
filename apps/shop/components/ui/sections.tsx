import { cn } from "@wuliuqi/ui/lib/utils";
import type { ComponentPropsWithRef } from "react";

export function Sections({
  children,
  className,
  ...props
}: ComponentPropsWithRef<"div">) {
  return (
    <div
      className={cn("flex min-w-0 flex-col gap-12 lg:gap-16", className)}
      {...props}
    >
      {children}
    </div>
  );
}
