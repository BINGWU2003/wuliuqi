"use client";

import { usePathname } from "next/navigation";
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
    { title: "商品管理", link: "/dashboard/accounts" },
  ],
  "/dashboard/xianyu": [
    { title: "工作台", link: "/dashboard/accounts" },
    { title: "商品管理", link: "/dashboard/accounts" },
  ],
  "/dashboard/xianyu/alerts": [
    { title: "工作台", link: "/dashboard/accounts" },
    { title: "闲鱼运营", link: "/dashboard/xianyu/shops" },
    { title: "站内提醒", link: "/dashboard/xianyu/alerts" },
  ],
  "/dashboard/xianyu/tasks": [
    { title: "工作台", link: "/dashboard/accounts" },
    { title: "闲鱼运营", link: "/dashboard/xianyu/shops" },
    { title: "同步任务", link: "/dashboard/xianyu/tasks" },
  ],
  "/dashboard/xianyu/sync": [
    { title: "工作台", link: "/dashboard/accounts" },
    { title: "闲鱼运营", link: "/dashboard/xianyu/shops" },
    { title: "同步日志", link: "/dashboard/xianyu/sync" },
  ],
  "/dashboard/xianyu/templates": [
    { title: "闲鱼运营", link: "/dashboard/xianyu/shops" },
    { title: "商品模板", link: "/dashboard/xianyu/templates" },
  ],
  "/dashboard/xianyu/shops": [
    { title: "工作台", link: "/dashboard/accounts" },
    { title: "闲鱼运营", link: "/dashboard/xianyu/shops" },
    { title: "店铺管理", link: "/dashboard/xianyu/shops" },
  ],
  "/dashboard/xianyu/operations": [
    { title: "工作台", link: "/dashboard/accounts" },
    { title: "闲鱼运营", link: "/dashboard/xianyu/shops" },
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

  return useMemo(() => {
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
  }, [pathname]);
}
