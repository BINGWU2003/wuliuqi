"use client";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@wuliuqi/ui/components/sheet";
import { cn } from "@wuliuqi/ui/lib/utils";
import { Menu, ShieldCheck, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ContactOptionsButton } from "@/components/contact-options-button";
import { MAIN_NAV_ITEMS, SHOP_CONFIG } from "@/lib/config";

export function MobileMenu() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          aria-label="打开导航菜单"
          className="flex size-11 items-center justify-center rounded-lg text-foreground/80 transition-colors hover:bg-accent hover:text-foreground md:hidden"
          type="button"
        >
          <Menu className="size-5" />
        </button>
      </SheetTrigger>
      <SheetContent
        className="flex w-[84vw] max-w-xs flex-col gap-0 p-0"
        side="left"
      >
        <SheetHeader className="flex h-16 flex-row items-center justify-between border-b border-border px-5 text-left">
          <div>
            <SheetTitle className="text-base font-semibold tracking-tight">
              {SHOP_CONFIG.siteName}
            </SheetTitle>
            <SheetDescription className="sr-only">
              商店主导航菜单
            </SheetDescription>
          </div>
          <button
            aria-label="关闭导航菜单"
            className="flex size-11 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            type="button"
            onClick={() => setOpen(false)}
          >
            <X className="size-4" />
          </button>
        </SheetHeader>

        <nav
          aria-label="移动端主导航"
          className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-contain px-3 py-4"
        >
          <Link
            className={cn(
              "rounded-lg px-3 py-2.5 text-base font-medium transition-colors hover:bg-accent",
              pathname === "/"
                ? "bg-accent text-foreground"
                : "text-muted-foreground",
            )}
            href="/"
            onClick={() => setOpen(false)}
          >
            首页
          </Link>
          {MAIN_NAV_ITEMS.map((item) => {
            const active =
              pathname === item.href ||
              (item.matchPrefix
                ? pathname.startsWith(item.matchPrefix)
                : false);

            return (
              <Link
                key={item.href}
                className={cn(
                  "rounded-lg px-3 py-2.5 text-base font-medium transition-colors hover:bg-accent",
                  active
                    ? "bg-accent text-foreground"
                    : "text-muted-foreground",
                )}
                href={item.href}
                onClick={() => setOpen(false)}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="space-y-3 border-t border-border p-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="size-4 shrink-0 text-positive" />
            <span>闲鱼担保交易 · 购前可随时核验</span>
          </div>
          <ContactOptionsButton className="h-10" />
        </div>
      </SheetContent>
    </Sheet>
  );
}
