"use client";

import { cn } from "@wuliuqi/ui/lib/utils";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MAIN_NAV_ITEMS } from "@/lib/config";

export function QuickLinks() {
  const pathname = usePathname();

  return (
    <div className="hidden items-center gap-1 md:flex">
      {MAIN_NAV_ITEMS.map((item) => {
        const active =
          pathname === item.href ||
          (item.matchPrefix ? pathname.startsWith(item.matchPrefix) : false);

        return (
          <Link
            key={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors hover:text-foreground",
              active
                ? "bg-accent text-foreground"
                : "text-muted-foreground",
            )}
            href={item.href}
          >
            {item.label}
          </Link>
        );
      })}
    </div>
  );
}
