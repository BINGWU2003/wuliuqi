import { cn } from "@wuliuqi/ui/lib/utils";
import type { ComponentPropsWithRef } from "react";

export function Page({
  children,
  className,
  ...props
}: ComponentPropsWithRef<"div">) {
  return (
    <div className={cn("py-6 lg:py-10", className)} {...props}>
      {children}
    </div>
  );
}
