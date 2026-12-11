import { cn } from "@wuliuqi/ui/lib/utils";
import type { ComponentPropsWithRef } from "react";

export function Container({
  children,
  className,
  ...props
}: ComponentPropsWithRef<"div">) {
  return (
    <div
      className={cn(
        "mx-auto w-full min-w-0 max-w-[1536px] px-4 sm:px-5 lg:px-10",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}
