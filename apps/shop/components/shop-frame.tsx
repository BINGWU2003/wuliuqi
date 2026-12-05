"use client";

import {
  applyTheme,
  getDocumentTheme,
  getNextTheme,
  persistTheme,
  type Theme,
} from "@wuliuqi/ui/lib/theme";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@wuliuqi/ui/components/tooltip";
import { cn } from "@wuliuqi/ui/lib/utils";
import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  Coins,
  Crosshair,
  Gamepad2,
  Home,
  LayoutGrid,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  Sun,
  Swords,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { ContactOptionsButton } from "@/components/contact-options-button";
import {
  ScrapsButton,
  ScrapsStatusDot,
} from "@/components/scraps-primitives";

const THEME_STORAGE_KEY = "wuliuqi-shop-theme";
const SIDEBAR_STORAGE_KEY = "wuliuqi-shop-sidebar-collapsed";

type RouteMeta = {
  breadcrumb: Array<{ href?: string; label: string }>;
  title: string;
};

const routeMetaMap: Record<string, RouteMeta> = {
  "/": {
    title: "账号总览",
    breadcrumb: [{ label: "五六七手游店" }, { label: "首页总览" }],
  },
  "/account-section": {
    title: "账号专区",
    breadcrumb: [
      { href: "/", label: "五六七手游店" },
      { label: "账号专区" },
    ],
  },
  "/codm-account-page": {
    title: "CODM 账号列表",
    breadcrumb: [
      { href: "/", label: "五六七手游店" },
      { href: "/account-section", label: "账号专区" },
      { label: "CODM" },
    ],
  },
  "/codm-account-info": {
    title: "CODM 账号详情",
    breadcrumb: [
      { href: "/", label: "五六七手游店" },
      { href: "/codm-account-page", label: "CODM 账号" },
      { label: "账号详情" },
    ],
  },
  "/sanguosha-account-page": {
    title: "三国杀账号列表",
    breadcrumb: [
      { href: "/", label: "五六七手游店" },
      { href: "/account-section", label: "账号专区" },
      { label: "三国杀" },
    ],
  },
  "/sanguosha-account-info": {
    title: "三国杀账号详情",
    breadcrumb: [
      { href: "/", label: "五六七手游店" },
      { href: "/sanguosha-account-page", label: "三国杀账号" },
      { label: "账号详情" },
    ],
  },
  "/recharge-section": {
    title: "CODM 充值计算器",
    breadcrumb: [
      { href: "/", label: "五六七手游店" },
      { label: "充值专区" },
    ],
  },
  "/guide": {
    title: "CODM 购买与使用指南",
    breadcrumb: [
      { href: "/", label: "五六七手游店" },
      { label: "指南" },
    ],
  },
};

const accountTabPaths = [
  "/account-section",
  "/codm-account-page",
  "/sanguosha-account-page",
];
const rechargeTabPaths = ["/recharge-section"];
const accountDetailPaths = ["/codm-account-info", "/sanguosha-account-info"];
const tabPaths = ["/", ...accountTabPaths, ...rechargeTabPaths, "/guide"];

type SidebarItem = {
  href: string;
  icon: ReactNode;
  label: string;
  match: (pathname: string) => boolean;
};

const sidebarGroups: Array<{ label: string; items: SidebarItem[] }> = [
  {
    label: "总览",
    items: [
      {
        href: "/",
        icon: <Home size={16} />,
        label: "首页市场",
        match: (p) => p === "/",
      },
      {
        href: "/account-section",
        icon: <LayoutGrid size={16} />,
        label: "账号专区",
        match: (p) => p === "/account-section",
      },
    ],
  },
  {
    label: "游戏目录",
    items: [
      {
        href: "/codm-account-page",
        icon: <Crosshair size={16} />,
        label: "CODM 账号",
        match: (p) =>
          p === "/codm-account-page" || p === "/codm-account-info",
      },
      {
        href: "/sanguosha-account-page",
        icon: <Swords size={16} />,
        label: "三国杀账号",
        match: (p) =>
          p === "/sanguosha-account-page" || p === "/sanguosha-account-info",
      },
    ],
  },
  {
    label: "工具与文档",
    items: [
      {
        href: "/recharge-section",
        icon: <Coins size={16} />,
        label: "充值计算器",
        match: (p) => p === "/recharge-section",
      },
      {
        href: "/guide",
        icon: <BookOpen size={16} />,
        label: "购买指南",
        match: (p) => p === "/guide",
      },
    ],
  },
];

export function ShopFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (saved === "1") {
        setCollapsed(true);
      }
    } catch {
      // Ignore storage failures in restricted contexts
    }
  }, []);

  function toggleSidebar() {
    setCollapsed((current) => {
      const next = !current;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // Ignore storage failures
      }
      return next;
    });
  }

  const meta = routeMetaMap[pathname] ?? {
    title: "五六七手游店",
    breadcrumb: [{ href: "/", label: "五六七手游店" }, { label: "页面" }],
  };
  const accountTabActive = accountTabPaths.includes(pathname);
  const rechargeTabActive = rechargeTabPaths.includes(pathname);
  const showBack = !tabPaths.includes(pathname);
  const showTabs = tabPaths.includes(pathname);
  const showMobileFloatingContact = !accountDetailPaths.includes(pathname);

  return (
    <TooltipProvider delayDuration={150}>
      <div className="min-h-screen bg-background text-foreground md:flex">
        {/* Desktop Sentry-style Collapsible Sidebar */}
        <aside
          aria-label="主侧边导航"
          className={cn(
            "sticky top-0 hidden h-screen shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-150 md:flex",
            collapsed ? "w-[56px]" : "w-[220px]",
          )}
        >
          {/* Brand Header */}
          <div
            className={cn(
              "flex h-12 shrink-0 items-center border-b border-sidebar-border",
              collapsed ? "justify-center px-2" : "justify-between px-3",
            )}
          >
            <Link
              className="flex min-w-0 items-center gap-2.5 outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md"
              href="/"
              title="五六七手游店首页"
            >
              <span className="grid size-7 shrink-0 place-items-center rounded-md border border-[var(--chonk-primary)] bg-primary font-mono text-xs font-bold tracking-tight text-primary-foreground shadow-[0_2px_0_0_var(--chonk-primary)]">
                567
              </span>
              {collapsed ? null : (
                <span className="min-w-0">
                  <span className="block truncate text-sm font-bold leading-tight text-foreground">
                    五六七手游店
                  </span>
                  <span className="block truncate font-mono text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                    Account Console
                  </span>
                </span>
              )}
            </Link>
          </div>

          {/* Navigation Groups */}
          <nav
            aria-label="侧边栏导航"
            className="flex-1 space-y-4 overflow-y-auto px-2 py-3"
          >
            {sidebarGroups.map((group) => (
              <div className="space-y-1" key={group.label}>
                {collapsed ? (
                  <div className="mx-auto my-1 h-px w-6 bg-sidebar-border" />
                ) : (
                  <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {group.label}
                  </div>
                )}
                {group.items.map((item) => {
                  const active = item.match(pathname);
                  const linkEl = (
                    <Link
                      key={item.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group relative flex h-8 items-center rounded-md text-[13px] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        collapsed
                          ? "justify-center px-0"
                          : "gap-2.5 px-2.5",
                        active
                          ? "bg-info-muted font-semibold text-accent-content"
                          : "text-muted-foreground hover:bg-sidebar-accent hover:text-foreground",
                      )}
                      href={item.href}
                    >
                      {active ? (
                        <span
                          aria-hidden="true"
                          className="absolute inset-y-1 left-0 w-[3px] rounded-r-full bg-primary"
                        />
                      ) : null}
                      <span
                        className={cn(
                          "shrink-0 transition-colors",
                          active
                            ? "text-primary"
                            : "text-muted-foreground group-hover:text-foreground",
                        )}
                      >
                        {item.icon}
                      </span>
                      {collapsed ? null : (
                        <span className="truncate">{item.label}</span>
                      )}
                    </Link>
                  );

                  if (!collapsed) {
                    return linkEl;
                  }

                  return (
                    <Tooltip key={item.href}>
                      <TooltipTrigger asChild>{linkEl}</TooltipTrigger>
                      <TooltipContent side="right">
                        {item.label}
                      </TooltipContent>
                    </Tooltip>
                  );
                })}
              </div>
            ))}
          </nav>

          {/* Sidebar Footer: Guarantee badge + Contact Seller + Collapse Toggle */}
          <div className="shrink-0 space-y-2 border-t border-sidebar-border p-2">
            {collapsed ? null : (
              <div className="flex items-center gap-2 rounded-md border border-border bg-background/70 px-2.5 py-1.5 text-[11px] text-muted-foreground">
                <ScrapsStatusDot tone="success" />
                <span className="truncate font-medium text-foreground/90">
                  闲鱼担保交易在线
                </span>
              </div>
            )}

            <div className={cn(collapsed && "flex justify-center")}>
              <ContactOptionsButton collapsed={collapsed} variant="sidebar" />
            </div>

            <div className={cn("flex", collapsed ? "justify-center" : "justify-end")}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <ScrapsButton
                    aria-label={collapsed ? "展开侧边栏" : "折叠侧边栏"}
                    className={cn(
                      "text-muted-foreground hover:text-foreground",
                      collapsed ? "size-8" : "h-8 w-full justify-between px-2.5 text-xs",
                    )}
                    size={collapsed ? "icon-sm" : "sm"}
                    variant="ghost"
                    onClick={toggleSidebar}
                  >
                    {collapsed ? (
                      <PanelLeftOpen size={15} />
                    ) : (
                      <>
                        <span>收起侧边栏</span>
                        <PanelLeftClose size={15} />
                      </>
                    )}
                  </ScrapsButton>
                </TooltipTrigger>
                {collapsed ? (
                  <TooltipContent side="right">展开侧边栏</TooltipContent>
                ) : null}
              </Tooltip>
            </div>
          </div>
        </aside>

        {/* Right Workspace Column */}
        <div className="flex min-h-screen min-w-0 flex-1 flex-col">
          {/* Compact Sticky Context Header */}
          <header className="sticky top-0 z-30 h-12 border-b border-border bg-surface/95 backdrop-blur">
            <div className="mx-auto flex h-full w-full max-w-[1440px] items-center justify-between gap-3 px-3 md:px-5 lg:px-6">
              {/* Mobile Left */}
              <div className="flex items-center gap-2 md:hidden">
                {showBack ? (
                  <ScrapsButton
                    aria-label="返回"
                    size="icon-sm"
                    title="返回"
                    variant="secondary"
                    onClick={() => router.back()}
                  >
                    <ArrowLeft size={16} />
                  </ScrapsButton>
                ) : (
                  <Link
                    className="flex items-center gap-2"
                    href="/"
                  >
                    <span className="grid size-7 place-items-center rounded-md border border-[var(--chonk-primary)] bg-primary font-mono text-xs font-bold text-primary-foreground shadow-[0_2px_0_0_var(--chonk-primary)]">
                      567
                    </span>
                  </Link>
                )}
              </div>

              {/* Mobile Centered Title */}
              <div className="truncate text-center text-sm font-bold text-foreground md:hidden">
                {meta.title}
              </div>

              {/* Desktop Breadcrumbs */}
              <div className="hidden min-w-0 items-center gap-1.5 text-xs md:flex">
                {showBack ? (
                  <ScrapsButton
                    aria-label="返回上一页"
                    className="mr-1"
                    size="xs"
                    variant="secondary"
                    onClick={() => router.back()}
                  >
                    <ArrowLeft size={13} />
                    返回
                  </ScrapsButton>
                ) : null}
                <nav
                  aria-label="面包屑导航"
                  className="flex min-w-0 items-center gap-1"
                >
                  {meta.breadcrumb.map((crumb, index) => {
                    const isLast = index === meta.breadcrumb.length - 1;

                    return (
                      <span
                        className="flex min-w-0 items-center gap-1"
                        key={`${crumb.label}-${index}`}
                      >
                        {index > 0 ? (
                          <ChevronRight
                            className="shrink-0 text-muted-foreground/60"
                            size={13}
                          />
                        ) : null}
                        {crumb.href && !isLast ? (
                          <Link
                            className="truncate text-muted-foreground transition-colors hover:text-foreground"
                            href={crumb.href}
                          >
                            {crumb.label}
                          </Link>
                        ) : (
                          <span
                            className={cn(
                              "truncate",
                              isLast
                                ? "font-semibold text-foreground"
                                : "text-muted-foreground",
                            )}
                          >
                            {crumb.label}
                          </span>
                        )}
                      </span>
                    );
                  })}
                </nav>
              </div>

              {/* Right Utility Actions */}
              <div className="flex shrink-0 items-center gap-2">
                <div className="hidden items-center gap-1.5 rounded-[5px] border border-border bg-secondary/70 px-2 py-1 text-[11px] font-medium text-muted-foreground lg:flex">
                  <ShieldCheck className="text-success-content" size={13} />
                  <span>实拍可核验 · 闲鱼担保</span>
                </div>
                <ShopThemeToggle />
              </div>
            </div>
          </header>

          {/* Main Fluid Workspace Content */}
          <div
            className={cn(
              "mx-auto w-full max-w-[1440px] flex-1 px-3 pt-3 md:px-5 md:py-5 lg:px-6",
              showTabs ? "pb-24 md:pb-8" : "pb-24 md:pb-8",
            )}
          >
            {children}
          </div>
        </div>

        {/* Mobile Floating Contact Button (non-detail routes) */}
        {showMobileFloatingContact ? (
          <ContactOptionsButton
            avoidBottomTabs={showTabs}
            variant="floating"
          />
        ) : null}

        {/* Mobile Bottom 4-Tab Bar */}
        {showTabs ? (
          <nav
            aria-label="底部导航"
            className="fixed inset-x-0 bottom-0 z-30 grid h-[60px] grid-cols-4 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(16,8,40,0.08)] backdrop-blur md:hidden"
          >
            <TabLink
              active={pathname === "/"}
              href="/"
              icon={<Home size={19} />}
            >
              首页
            </TabLink>
            <TabLink
              active={accountTabActive}
              href="/account-section"
              icon={<Gamepad2 size={19} />}
            >
              账号专区
            </TabLink>
            <TabLink
              active={rechargeTabActive}
              href="/recharge-section"
              icon={<Coins size={19} />}
            >
              充值专区
            </TabLink>
            <TabLink
              active={pathname === "/guide"}
              href="/guide"
              icon={<BookOpen size={19} />}
            >
              指南
            </TabLink>
          </nav>
        ) : null}
      </div>
    </TooltipProvider>
  );
}

function ShopThemeToggle() {
  const [theme, setTheme] = useState<Theme>("light");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const initialTheme = getDocumentTheme(THEME_STORAGE_KEY);
    setTheme(initialTheme);
    applyTheme(initialTheme);
    setMounted(true);
  }, []);

  const isDark = mounted && theme === "dark";

  function handleToggle() {
    const nextTheme = getNextTheme(theme);
    setTheme(nextTheme);
    applyTheme(nextTheme);
    persistTheme(THEME_STORAGE_KEY, nextTheme);
  }

  return (
    <ScrapsButton
      aria-label={isDark ? "切换到浅色模式" : "切换到深色模式"}
      className="gap-1.5 px-2.5 md:h-8"
      size="sm"
      title={isDark ? "切换到浅色模式" : "切换到深色模式"}
      variant="secondary"
      onClick={handleToggle}
    >
      {isDark ? <Sun size={14} /> : <Moon size={14} />}
      <span className="hidden text-xs sm:inline">
        {isDark ? "浅色" : "深色"}
      </span>
    </ScrapsButton>
  );
}

function TabLink({
  active,
  children,
  href,
  icon,
}: {
  active: boolean;
  children: ReactNode;
  href: string;
  icon: ReactNode;
}) {
  return (
    <Link
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-muted-foreground transition-colors",
        active && "text-primary",
      )}
      href={href}
    >
      {active ? (
        <span className="absolute top-0 h-[3px] w-8 rounded-b-full bg-primary" />
      ) : null}
      {icon}
      <span>{children}</span>
    </Link>
  );
}
