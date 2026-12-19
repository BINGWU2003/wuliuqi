"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Image from "next/image";
import Link from "next/link";
import {
  usePathname,
  useRouter,
  useSearchParams,
  type ReadonlyURLSearchParams,
} from "next/navigation";
import { toast } from "sonner";
import { Icons } from "@/components/icons";
import { useXianyuAlerts } from "@/components/layout/xianyu-alerts-bell";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { navGroups } from "@/config/nav-config";
import { fetchMe, logout } from "@/lib/client-api";
import { errorMessage } from "@/lib/feedback";
import { cn } from "@/lib/utils";
import type { NavGroup, NavItem } from "@/types";

const itemClass =
  "text-sidebar-foreground/80 hover:bg-sidebar-accent/30 hover:text-sidebar-foreground data-active:bg-sidebar-accent data-active:font-medium data-active:text-sidebar-accent-foreground data-active:hover:bg-sidebar-accent [&>svg]:text-sidebar-foreground/60 data-active:[&>svg:first-child]:text-sidebar-primary";
const branchActiveClass =
  "font-medium text-sidebar-foreground [&>svg:first-child]:text-sidebar-primary";
const subItemClass =
  "text-sidebar-foreground/80 hover:bg-sidebar-accent/30 hover:text-sidebar-foreground data-active:bg-sidebar-accent data-active:font-medium data-active:text-sidebar-accent-foreground data-active:hover:bg-sidebar-accent";
const railPadding = "group-data-[collapsible=icon]:px-1";

export default function AppSidebar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeUrl = getActiveUrl(pathname, searchParams, navGroups);
  const { data: alerts } = useXianyuAlerts();
  const xianyuAlertCount = alerts?.count ?? 0;

  return (
    <Sidebar collapsible="icon" variant="inset">
      <SidebarHeader className={railPadding}>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              render={<Link href="/dashboard/accounts" />}
              className="hover:bg-sidebar-accent/40"
            >
              <Image
                src="/icon.svg"
                alt="五六七管理端"
                width={32}
                height={32}
                priority
                unoptimized
                className="size-8 shrink-0 rounded-lg"
              />
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-semibold">五六七管理端</span>
                <span className="text-muted-foreground truncate text-xs">
                  运营控制台
                </span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent className="overflow-x-hidden">
        {navGroups.map((group) => (
          <SidebarGroup
            key={group.label || "ungrouped"}
            className={railPadding}
          >
            {group.label && (
              <SidebarGroupLabel className="group-data-[collapsible=icon]:pointer-events-none">
                {group.label}
              </SidebarGroupLabel>
            )}
            <SidebarMenu className="gap-0.5">
              {group.items.map((item) => (
                <NavMainItem
                  key={item.title}
                  item={item}
                  activeUrl={activeUrl}
                  xianyuAlertCount={xianyuAlertCount}
                />
              ))}
            </SidebarMenu>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter className={railPadding}>
        <NavUser />
      </SidebarFooter>
    </Sidebar>
  );
}

function matchesUrl(
  pathname: string,
  searchParams: ReadonlyURLSearchParams,
  url: string,
) {
  if (url === "#") return false;
  const [targetPath, targetQuery] = url.split("?");
  if (!targetPath) return false;

  if (targetQuery) {
    if (pathname !== targetPath) return false;
    const expected = new URLSearchParams(targetQuery);
    for (const [key, value] of expected.entries()) {
      if (searchParams.get(key) !== value) return false;
    }
    return true;
  }

  return (
    pathname === targetPath ||
    (targetPath !== "/" && pathname.startsWith(`${targetPath}/`))
  );
}

function getActiveUrl(
  pathname: string,
  searchParams: ReadonlyURLSearchParams,
  groups: NavGroup[],
) {
  const urls = groups.flatMap((group) =>
    group.items.flatMap((item) => [
      item.url,
      ...(item.items ?? []).map((child) => child.url),
    ]),
  );
  return urls.reduce<string | undefined>(
    (best, url) =>
      matchesUrl(pathname, searchParams, url) &&
      url.length > (best?.length ?? 0)
        ? url
        : best,
    undefined,
  );
}

function NavMainItem({
  item,
  activeUrl,
  xianyuAlertCount,
}: {
  item: NavItem;
  activeUrl?: string;
  xianyuAlertCount: number;
}) {
  const { state, isMobile, setOpenMobile } = useSidebar();
  const Icon = item.icon ? Icons[item.icon] : Icons.logo;
  const children = item.items ?? [];
  const hasActiveChild = children.some((child) => child.url === activeUrl);
  const [open, setOpen] = useState(Boolean(item.isActive || hasActiveChild));
  const [prevHasActiveChild, setPrevHasActiveChild] = useState(hasActiveChild);
  const closeMobile = () => setOpenMobile(false);

  if (hasActiveChild !== prevHasActiveChild) {
    setPrevHasActiveChild(hasActiveChild);
    if (hasActiveChild) {
      setOpen(true);
    }
  }

  if (children.length === 0) {
    const active = item.url === activeUrl;
    return (
      <SidebarMenuItem>
        <SidebarMenuButton
          render={
            <Link
              href={item.url}
              aria-label={item.title}
              aria-current={active ? "page" : undefined}
            />
          }
          tooltip={item.title}
          isActive={active}
          className={itemClass}
          onClick={closeMobile}
        >
          <Icon />
          <span>{item.title}</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
    );
  }

  const showGroupAlert = item.title === "闲鱼运营" && xianyuAlertCount > 0;

  if (state === "collapsed" && !isMobile) {
    return (
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <SidebarMenuButton
                tooltip={item.title}
                isActive={hasActiveChild}
                className={cn(
                  itemClass,
                  "data-popup-open:bg-sidebar-accent data-popup-open:text-sidebar-accent-foreground",
                )}
              />
            }
          >
            <Icon />
            <span>{item.title}</span>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side="right"
            align="start"
            sideOffset={16}
            className="w-auto min-w-52 p-0 shadow-lg"
          >
            <DropdownMenuGroup className="border-b px-2.5 py-2">
              <DropdownMenuLabel className="text-foreground flex items-center gap-2 p-0 text-sm">
                <Icon className="text-muted-foreground size-4" />
                {item.title}
                {showGroupAlert ? (
                  <Badge
                    variant="destructive"
                    className="ml-auto h-5 px-1.5 text-xs tabular-nums"
                  >
                    {xianyuAlertCount}
                  </Badge>
                ) : (
                  <span className="text-muted-foreground ml-auto text-xs font-normal tabular-nums">
                    {children.length}
                  </span>
                )}
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuGroup className="max-h-96 overflow-y-auto p-1">
              {children.map((child) => {
                const ChildIcon = child.icon ? Icons[child.icon] : null;
                const active = child.url === activeUrl;
                return (
                  <DropdownMenuItem
                    key={child.title}
                    render={
                      <Link
                        href={child.url}
                        aria-label={child.title}
                        aria-current={active ? "page" : undefined}
                      />
                    }
                    className={cn(
                      "[&_svg]:text-muted-foreground",
                      active && "bg-accent text-accent-foreground font-medium",
                    )}
                  >
                    {ChildIcon && <ChildIcon />}
                    <span className="flex-1">{child.title}</span>
                    {child.url === "/dashboard/xianyu/alerts" &&
                    xianyuAlertCount > 0 ? (
                      <Badge
                        variant="destructive"
                        className="h-5 px-1.5 text-xs tabular-nums"
                      >
                        {xianyuAlertCount}
                      </Badge>
                    ) : null}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    );
  }

  const branchActive = hasActiveChild && item.url !== activeUrl;

  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      render={<SidebarMenuItem />}
    >
      <CollapsibleTrigger
        render={
          <SidebarMenuButton
            tooltip={item.title}
            isActive={item.url === activeUrl}
            className={cn(
              "group/collapsible",
              itemClass,
              branchActive && branchActiveClass,
            )}
          />
        }
      >
        {item.icon && <Icon />}
        <span className="flex-1 truncate">{item.title}</span>
        {showGroupAlert && !open ? (
          <Badge
            variant="destructive"
            className="h-5 px-1.5 text-[11px] tabular-nums"
          >
            {xianyuAlertCount}
          </Badge>
        ) : null}
        <Icons.chevronRight className="ml-auto transition-transform duration-200 group-data-panel-open/collapsible:rotate-90" />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <SidebarMenuSub className="gap-0.5 py-1">
          {children.map((child) => {
            const active = child.url === activeUrl;
            const ChildIcon = child.icon ? Icons[child.icon] : null;
            return (
              <SidebarMenuSubItem key={child.title}>
                <SidebarMenuSubButton
                  render={
                    <Link
                      href={child.url}
                      aria-label={child.title}
                      aria-current={active ? "page" : undefined}
                    />
                  }
                  isActive={active}
                  className={subItemClass}
                  onClick={closeMobile}
                >
                  {ChildIcon && <ChildIcon />}
                  <span className="flex-1 truncate">{child.title}</span>
                  {child.url === "/dashboard/xianyu/alerts" &&
                  xianyuAlertCount > 0 ? (
                    <Badge
                      variant="destructive"
                      className="h-4 px-1 text-[10px] tabular-nums"
                    >
                      {xianyuAlertCount}
                    </Badge>
                  ) : null}
                </SidebarMenuSubButton>
              </SidebarMenuSubItem>
            );
          })}
        </SidebarMenuSub>
      </CollapsibleContent>
    </Collapsible>
  );
}

function NavUser() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { isMobile, state } = useSidebar();
  const railMenu = state === "collapsed" && !isMobile;

  const { data: user } = useQuery({
    queryKey: ["auth", "me"],
    queryFn: fetchMe,
    retry: false,
    staleTime: 5 * 60_000,
  });

  const logoutMutation = useMutation({
    mutationFn: logout,
    onSuccess: () => {
      queryClient.clear();
      router.replace("/auth/sign-in");
      router.refresh();
    },
    onError: (err) => {
      toast.error(errorMessage(err, "退出登录失败"));
    },
  });

  const displayName = user?.name || user?.email?.split("@")[0] || "管理员";
  const email = user?.email || "已登录会话";
  const initials = displayName.slice(0, 2).toUpperCase();

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <SidebarMenuButton
                size="lg"
                className="data-popup-open:bg-sidebar-accent data-popup-open:text-sidebar-accent-foreground"
              />
            }
          >
            <Avatar className="size-8 rounded-lg">
              <AvatarFallback className="bg-primary/10 text-primary rounded-lg text-xs font-semibold">
                {initials}
              </AvatarFallback>
            </Avatar>
            <div className="grid flex-1 text-left text-sm leading-tight">
              <span className="truncate font-semibold">{displayName}</span>
              <span className="text-muted-foreground truncate text-xs">
                {email}
              </span>
            </div>
            <Icons.chevronsUpDown className="text-muted-foreground ml-auto size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className={isMobile ? "w-(--anchor-width) min-w-60" : "w-64"}
            side={isMobile ? "top" : "right"}
            align={isMobile ? "start" : "end"}
            sideOffset={isMobile ? 4 : railMenu ? 16 : 8}
            alignOffset={isMobile ? 0 : -8}
          >
            <DropdownMenuGroup>
              <DropdownMenuLabel className="text-foreground px-2 py-1.5 font-normal">
                <div className="flex items-center gap-2">
                  <Avatar className="size-8 rounded-lg">
                    <AvatarFallback className="bg-primary/10 text-primary rounded-lg text-xs font-semibold">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                  <div className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-semibold">
                      {displayName}
                    </span>
                    <span className="text-muted-foreground truncate text-xs">
                      {email}
                    </span>
                  </div>
                </div>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem
                onClick={() => router.push("/dashboard/overview")}
              >
                <Icons.dashboard />
                业务统计
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => router.push("/dashboard/platform")}
              >
                <Icons.key />
                开放平台
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem
                disabled={logoutMutation.isPending}
                onClick={() => logoutMutation.mutate()}
              >
                {logoutMutation.isPending ? (
                  <Icons.spinner className="animate-spin" />
                ) : (
                  <Icons.logout aria-hidden />
                )}
                {logoutMutation.isPending ? "退出中..." : "退出登录"}
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
