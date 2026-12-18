"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useMemo } from "react";

type BreadcrumbItem = {
  title: string;
  link: string;
};

const routeMapping: Record<string, BreadcrumbItem[]> = {
  "/dashboard": [{ title: "工作台", link: "/dashboard/accounts" }],
  "/dashboard/overview": [
    { title: "工作台", link: "/dashboard/accounts" },
    { title: "业务统计", link: "/dashboard/overview" },
  ],
  "/dashboard/accounts": [
    { title: "工作台", link: "/dashboard/accounts" },
    { title: "账号管理", link: "/dashboard/accounts" },
    { title: "全部账号", link: "/dashboard/accounts" },
  ],

  "/dashboard/xianyu": [
    { title: "工作台", link: "/dashboard/accounts" },
    { title: "闲鱼运营", link: "/dashboard/xianyu" },
    { title: "待审核商品", link: "/dashboard/xianyu" },
  ],
  "/dashboard/xianyu/sync": [
    { title: "工作台", link: "/dashboard/accounts" },
    { title: "闲鱼运营", link: "/dashboard/xianyu" },
    { title: "同步日志", link: "/dashboard/xianyu/sync" },
  ],
  "/dashboard/xianyu/operations": [
    { title: "工作台", link: "/dashboard/accounts" },
    { title: "闲鱼运营", link: "/dashboard/xianyu" },
    { title: "商品历史", link: "/dashboard/xianyu/operations" },
  ],
  "/dashboard/emails": [
    { title: "工作台", link: "/dashboard/accounts" },
    { title: "邮箱管理", link: "/dashboard/emails" },
    { title: "邮箱列表", link: "/dashboard/emails" },
  ],
  "/dashboard/emails/postfixes": [
    { title: "工作台", link: "/dashboard/accounts" },
    { title: "邮箱管理", link: "/dashboard/emails" },
    { title: "邮箱后缀", link: "/dashboard/emails/postfixes" },
  ],
  "/dashboard/attribute-definitions": [
    { title: "工作台", link: "/dashboard/accounts" },
    { title: "属性定义", link: "/dashboard/attribute-definitions" },
  ],
  "/dashboard/platform": [
    { title: "工作台", link: "/dashboard/accounts" },
    { title: "开放平台", link: "/dashboard/platform" },
  ],
};

export function useBreadcrumbs() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const view = searchParams.get("view");

  return useMemo(() => {
    if (pathname === "/dashboard/xianyu" && view === "catalog") {
      return [
        { title: "工作台", link: "/dashboard/accounts" },
        { title: "闲鱼运营", link: "/dashboard/xianyu" },
        { title: "店铺管理", link: "/dashboard/xianyu?view=catalog" },
      ];
    }

    if (routeMapping[pathname]) {
      return routeMapping[pathname];
    }

    if (pathname.startsWith("/dashboard/carousels/")) {
      return [
        { title: "工作台", link: "/dashboard/accounts" },
        { title: "首页轮播", link: pathname },
      ];
    }

    const segments = pathname.split("/").filter(Boolean);
    return segments.map((segment, index) => {
      const path = `/${segments.slice(0, index + 1).join("/")}`;
      return {
        title: segment === "dashboard" ? "工作台" : segment,
        link: path,
      };
    });
  }, [pathname, view]);
}
