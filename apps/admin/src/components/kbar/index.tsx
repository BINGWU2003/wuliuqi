"use client";
import { navGroups } from "@/config/nav-config";
import {
  KBarAnimator,
  KBarPortal,
  KBarPositioner,
  KBarProvider,
  KBarSearch,
} from "kbar";
import { Kbd } from "@/components/ui/kbd";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import RenderResults from "./render-result";
import useThemeSwitching from "./use-theme-switching";

export default function KBar({ children }: { children: React.ReactNode }) {
  const router = useRouter();

  const actions = useMemo(() => {
    const navigateTo = (url: string) => {
      router.push(url);
    };

    const allItems = navGroups.flatMap((group) => group.items);

    return allItems.flatMap((navItem) => {
      const baseAction =
        navItem.url !== "#"
          ? {
              id: `${navItem.url}-action`,
              name: navItem.title,
              shortcut: navItem.shortcut,
              keywords: `${navItem.title} ${navItem.url}`,
              section: "页面导航",
              subtitle: `前往 ${navItem.title}`,
              perform: () => navigateTo(navItem.url),
            }
          : null;

      const childActions =
        navItem.items?.map((childItem) => ({
          id: `${childItem.url}-action`,
          name: childItem.title,
          shortcut: childItem.shortcut,
          keywords: `${navItem.title} ${childItem.title} ${childItem.url}`,
          section: navItem.title,
          subtitle: `前往 ${childItem.title}`,
          perform: () => navigateTo(childItem.url),
        })) ?? [];

      return baseAction ? [baseAction, ...childActions] : childActions;
    });
  }, [router]);

  return (
    <KBarProvider actions={actions}>
      <KBarComponent>{children}</KBarComponent>
    </KBarProvider>
  );
}

function KBarComponent({ children }: { children: React.ReactNode }) {
  useThemeSwitching();

  return (
    <>
      <KBarPortal>
        <KBarPositioner className="bg-black/10 supports-backdrop-filter:backdrop-blur-xs fixed inset-0 z-99999 flex items-start! justify-center p-4! pt-[14vh]!">
          <KBarAnimator className="bg-popover text-popover-foreground ring-foreground/10 relative mx-auto w-full max-w-[600px] overflow-hidden rounded-xl shadow-lg ring-1">
            <div className="bg-popover sticky top-0 z-10 border-b">
              <KBarSearch
                defaultPlaceholder="输入页面名称或命令..."
                className="placeholder:text-muted-foreground h-12 w-full border-none bg-transparent px-4 text-base outline-hidden focus:ring-0 focus:outline-hidden md:text-sm"
              />
            </div>
            <div className="h-[400px]">
              <RenderResults />
            </div>
            <div className="text-muted-foreground bg-muted/50 flex h-10 items-center gap-4 border-t px-3 text-xs">
              <span className="flex items-center gap-1">
                <Kbd>↑</Kbd>
                <Kbd>↓</Kbd> 切换
              </span>
              <span className="flex items-center gap-1">
                <Kbd>↵</Kbd> 打开
              </span>
              <span className="flex items-center gap-1">
                <Kbd>esc</Kbd> 关闭
              </span>
            </div>
          </KBarAnimator>
        </KBarPositioner>
      </KBarPortal>
      {children}
    </>
  );
}
