"use client";

import { Button } from "@wuliuqi/ui/components/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@wuliuqi/ui/components/sheet";
import { Spinner } from "@wuliuqi/ui/components/spinner";
import { toast } from "@wuliuqi/ui/components/sonner";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@wuliuqi/ui/components/tooltip";
import { cn } from "@wuliuqi/ui/lib/utils";
import {
  ChevronRight,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { StudioCommandPalette } from "@/components/studio-command-palette";
import {
  getStudioBreadcrumb,
  isStudioNavActive,
  STUDIO_NAV_GROUPS,
  STUDIO_SYSTEM_NAV_ITEM,
  type StudioNavItem,
} from "@/components/studio-nav";
import { StudioThemeSwitcher } from "@/components/studio-theme-switcher";
import { logout } from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";

const SIDEBAR_STORAGE_KEY = "wuliuqi-admin-sidebar-collapsed";

export function AdminFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  const breadcrumb = getStudioBreadcrumb(pathname);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (saved === "true") {
        setCollapsed(true);
      }
    } catch {
      // ignore storage error
    }
  }, []);

  const toggleSidebar = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // ignore storage error
      }
      return next;
    });
  }, []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.isComposing) {
        return;
      }

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "b") {
        event.preventDefault();
        toggleSidebar();
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [toggleSidebar]);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  const handleLogout = useCallback(async () => {
    if (loggingOut) {
      return;
    }

    setLoggingOut(true);

    try {
      await logout();
      router.replace("/login");
      router.refresh();
    } catch (logoutError) {
      toast.error(errorMessage(logoutError, "退出登录失败"));
    } finally {
      setLoggingOut(false);
    }
  }, [loggingOut, router]);

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop Studio Sidebar */}
      <aside
        className={cn(
          "sticky top-0 hidden h-screen shrink-0 flex-col border-r border-border bg-sidebar transition-[width] duration-200 md:flex",
          collapsed ? "w-14" : "w-[228px]",
        )}
      >
        <div
          className={cn(
            "flex h-12 shrink-0 items-center border-b border-border",
            collapsed ? "justify-center px-2" : "justify-between px-3",
          )}
        >
          <Link
            className="flex min-w-0 items-center gap-2.5 outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
            href="/accounts"
          >
            <span className="grid size-7 shrink-0 place-items-center rounded-md border border-brand-border bg-brand font-mono text-[11px] font-semibold text-brand-foreground">
              567
            </span>
            {!collapsed ? (
              <span className="truncate text-sm font-medium tracking-tight text-foreground">
                五六七 Studio
              </span>
            ) : null}
          </Link>
        </div>

        <nav
          aria-label="管理导航"
          className="studio-scrollbar flex-1 space-y-4 overflow-y-auto px-2 py-3"
        >
          {STUDIO_NAV_GROUPS.map((group, groupIndex) => (
            <div className="space-y-1" key={group.id}>
              {!collapsed ? (
                <div className="px-2 pb-1 text-[11px] font-medium tracking-wide text-muted-foreground">
                  {group.label}
                </div>
              ) : groupIndex > 0 ? (
                <div className="mx-1.5 my-2 border-t border-border" />
              ) : null}
              {group.items.map((item) => (
                <SidebarNavLink
                  active={isStudioNavActive(pathname, item.href)}
                  collapsed={collapsed}
                  item={item}
                  key={item.href}
                />
              ))}
            </div>
          ))}
        </nav>

        <div className="shrink-0 space-y-1 border-t border-border p-2">
          <SidebarNavLink
            active={isStudioNavActive(pathname, STUDIO_SYSTEM_NAV_ITEM.href)}
            collapsed={collapsed}
            item={STUDIO_SYSTEM_NAV_ITEM}
          />
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                aria-label={collapsed ? "展开侧边栏" : "折叠侧边栏"}
                className={cn(
                  "flex h-8 w-full items-center gap-2.5 rounded-md px-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground",
                  collapsed && "justify-center px-0",
                )}
                type="button"
                onClick={toggleSidebar}
              >
                {collapsed ? (
                  <PanelLeftOpen className="size-4 shrink-0" />
                ) : (
                  <>
                    <PanelLeftClose className="size-4 shrink-0" />
                    <span className="flex-1 text-left">收起侧边栏</span>
                    <kbd className="rounded border border-border bg-surface-subtle px-1 py-0.5 font-mono text-[10px] text-muted-foreground">
                      ⌘B
                    </kbd>
                  </>
                )}
              </button>
            </TooltipTrigger>
            {collapsed ? (
              <TooltipContent side="right">展开侧边栏 (⌘B)</TooltipContent>
            ) : null}
          </Tooltip>
        </div>
      </aside>

      {/* Main Fluid Workbench Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border bg-sidebar/95 px-3 backdrop-blur md:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <Button
              aria-label="打开导航菜单"
              className="size-8 text-muted-foreground hover:text-foreground md:hidden"
              size="icon-sm"
              type="button"
              variant="ghost"
              onClick={() => setMobileNavOpen(true)}
            >
              <Menu className="size-4" />
            </Button>

            <nav
              aria-label="面包屑"
              className="flex min-w-0 items-center gap-1.5 text-xs"
            >
              <span className="hidden text-muted-foreground sm:inline">
                {breadcrumb.groupLabel}
              </span>
              <ChevronRight className="hidden size-3.5 text-muted-foreground/60 sm:inline" />
              <Link
                className={cn(
                  "truncate font-medium transition-colors",
                  breadcrumb.subLabel
                    ? "text-muted-foreground hover:text-foreground"
                    : "text-foreground",
                )}
                href={breadcrumb.pageHref}
              >
                {breadcrumb.pageLabel}
              </Link>
              {breadcrumb.subLabel ? (
                <>
                  <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/60" />
                  <span className="truncate font-medium text-foreground">
                    {breadcrumb.subLabel}
                  </span>
                </>
              ) : null}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              aria-label="打开命令面板"
              className="inline-flex h-8 items-center gap-2 rounded-md border border-border bg-surface-subtle px-2.5 text-xs text-muted-foreground transition-colors hover:border-border-strong hover:text-foreground"
              type="button"
              onClick={() => setCommandOpen(true)}
            >
              <Search className="size-3.5" />
              <span className="hidden sm:inline">搜索模块或命令...</span>
              <kbd className="hidden rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline">
                ⌘K
              </kbd>
            </button>

            <StudioThemeSwitcher mode="dropdown" />

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  aria-label="退出登录"
                  className="size-8 text-muted-foreground hover:text-destructive"
                  disabled={loggingOut}
                  size="icon-sm"
                  type="button"
                  variant="ghost"
                  onClick={handleLogout}
                >
                  {loggingOut ? (
                    <Spinner className="size-3.5" />
                  ) : (
                    <LogOut className="size-4" />
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                {loggingOut ? "退出中..." : "退出登录"}
              </TooltipContent>
            </Tooltip>
          </div>
        </header>

        <main className="min-w-0 flex-1 px-4 py-4 md:px-6 md:py-5">
          {children}
        </main>
      </div>

      {/* Mobile Navigation Drawer */}
      <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <SheetContent
          className="flex w-[272px] max-w-[85vw] flex-col gap-0 border-r border-border bg-sidebar p-0"
          side="left"
        >
          <SheetTitle className="sr-only">管理端导航</SheetTitle>
          <SheetDescription className="sr-only">
            选择业务模块、切换主题或退出登录
          </SheetDescription>

          <div className="flex h-12 shrink-0 items-center justify-between border-b border-border px-3">
            <Link
              className="flex items-center gap-2.5"
              href="/accounts"
              onClick={() => setMobileNavOpen(false)}
            >
              <span className="grid size-7 place-items-center rounded-md border border-brand-border bg-brand font-mono text-[11px] font-semibold text-brand-foreground">
                567
              </span>
              <span className="text-sm font-medium tracking-tight">
                五六七 Studio
              </span>
            </Link>
            <Button
              aria-label="关闭导航"
              className="size-8 text-muted-foreground"
              size="icon-sm"
              type="button"
              variant="ghost"
              onClick={() => setMobileNavOpen(false)}
            >
              <X className="size-4" />
            </Button>
          </div>

          <nav
            aria-label="移动端管理导航"
            className="studio-scrollbar flex-1 space-y-4 overflow-y-auto px-2.5 py-3"
          >
            {STUDIO_NAV_GROUPS.map((group) => (
              <div className="space-y-1" key={group.id}>
                <div className="px-2 pb-1 text-[11px] font-medium tracking-wide text-muted-foreground">
                  {group.label}
                </div>
                {group.items.map((item) => (
                  <SidebarNavLink
                    active={isStudioNavActive(pathname, item.href)}
                    collapsed={false}
                    item={item}
                    key={item.href}
                    onClick={() => setMobileNavOpen(false)}
                  />
                ))}
              </div>
            ))}
            <div className="space-y-1 border-t border-border pt-3">
              <SidebarNavLink
                active={isStudioNavActive(pathname, STUDIO_SYSTEM_NAV_ITEM.href)}
                collapsed={false}
                item={STUDIO_SYSTEM_NAV_ITEM}
                onClick={() => setMobileNavOpen(false)}
              />
            </div>
          </nav>

          <div className="shrink-0 space-y-3 border-t border-border p-3">
            <StudioThemeSwitcher className="w-full" mode="segmented" />
            <Button
              className="w-full justify-start text-xs text-muted-foreground hover:text-destructive"
              disabled={loggingOut}
              size="sm"
              type="button"
              variant="outline"
              onClick={handleLogout}
            >
              {loggingOut ? (
                <Spinner className="size-3.5" />
              ) : (
                <LogOut className="size-3.5" />
              )}
              <span>{loggingOut ? "退出中..." : "退出登录"}</span>
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      <StudioCommandPalette
        open={commandOpen}
        onLogout={handleLogout}
        onOpenChange={setCommandOpen}
        onToggleSidebar={toggleSidebar}
      />
    </div>
  );
}

function SidebarNavLink({
  active,
  collapsed,
  item,
  onClick,
}: {
  active: boolean;
  collapsed: boolean;
  item: StudioNavItem;
  onClick?: () => void;
}) {
  const Icon = item.icon;
  const link = (
    <Link
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative flex h-8 items-center gap-2.5 rounded-md px-2 text-[13px] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
        collapsed && "justify-center px-0",
        active
          ? "bg-surface-hover text-foreground"
          : "text-muted-foreground hover:bg-surface-hover/70 hover:text-foreground",
      )}
      href={item.href}
      onClick={onClick}
    >
      {active ? (
        <span className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-full bg-brand-accent" />
      ) : null}
      <Icon
        className={cn(
          "size-4 shrink-0 transition-colors",
          active
            ? "text-brand-accent"
            : "text-muted-foreground group-hover:text-foreground",
        )}
      />
      {!collapsed ? <span className="truncate">{item.label}</span> : null}
    </Link>
  );

  if (!collapsed) {
    return link;
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right">{item.label}</TooltipContent>
    </Tooltip>
  );
}
