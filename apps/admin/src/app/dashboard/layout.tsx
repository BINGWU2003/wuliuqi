import KBar from "@/components/kbar";
import AppSidebar from "@/components/layout/app-sidebar";
import Header from "@/components/layout/header";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import type { Metadata } from "next";
import { Suspense, type CSSProperties } from "react";
import { cookies } from "next/headers";

export const metadata: Metadata = {
  title: "五六七管理端",
  description: "五六七账号、闲鱼运营、邮箱、开放平台与系统配置管理台",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();
  const sidebarCookie = cookieStore.get("sidebar_state")?.value;
  const defaultOpen =
    sidebarCookie === undefined ? true : sidebarCookie === "true";

  return (
    <KBar>
      <Suspense fallback={null}>
        <SidebarProvider
          defaultOpen={defaultOpen}
          className="h-dvh"
          style={{ "--sidebar-width-icon": "2.375rem" } as CSSProperties}
        >
          <a
            href="#main-content"
            className="bg-background ring-ring sr-only rounded-md px-3 py-2 text-sm font-medium shadow focus:not-sr-only focus:absolute focus:top-2 focus:start-2 focus:z-50 focus:ring-2"
          >
            跳至正文内容
          </a>
          <AppSidebar />
          <SidebarInset
            id="main-content"
            tabIndex={-1}
            className="md:ring-foreground/10 min-h-0 min-w-0 overflow-hidden outline-none md:ring-1 md:peer-data-[variant=inset]:peer-data-[state=collapsed]:ml-0.5"
          >
            <Header />
            <div
              data-slot="page-scroller"
              className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden overflow-y-auto"
            >
              {children}
            </div>
          </SidebarInset>
        </SidebarProvider>
      </Suspense>
    </KBar>
  );
}
