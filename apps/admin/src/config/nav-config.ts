import type { NavGroup } from "@/types";

export const navGroups: NavGroup[] = [
  {
    label: "概览",
    items: [
      {
        title: "业务统计",
        url: "/dashboard/overview",
        icon: "dashboard",
        shortcut: ["g", "o"],
        items: [],
      },
    ],
  },
  {
    label: "核心业务",
    items: [
      {
        title: "商品管理",
        url: "/dashboard/accounts",
        icon: "product",
        shortcut: ["g", "a"],
        items: [],
      },
      {
        title: "闲鱼运营",
        url: "#",
        icon: "store",
        isActive: true,
        items: [
          {
            title: "店铺管理",
            url: "/dashboard/xianyu/shops",
            icon: "store",
            shortcut: ["g", "x"],
          },
          {
            title: "商品模板",
            url: "/dashboard/xianyu/templates",
            icon: "forms",
          },
          {
            title: "站内提醒",
            url: "/dashboard/xianyu/alerts",
            icon: "notification",
          },
          {
            title: "同步任务",
            url: "/dashboard/xianyu/tasks",
            icon: "refresh",
          },
          {
            title: "同步日志",
            url: "/dashboard/xianyu/sync",
            icon: "history",
          },
        ],
      },
      {
        title: "邮箱管理",
        url: "#",
        icon: "mail",
        isActive: false,
        items: [
          {
            title: "邮箱列表",
            url: "/dashboard/emails",
            icon: "mail",
            shortcut: ["g", "e"],
          },
          {
            title: "邮箱后缀",
            url: "/dashboard/emails/postfixes",
            icon: "tag",
          },
        ],
      },
    ],
  },
  {
    label: "配置与开放",
    items: [
      {
        title: "属性定义",
        url: "/dashboard/attribute-definitions",
        icon: "adjustments",
        shortcut: ["g", "d"],
        items: [],
      },
      {
        title: "开放平台",
        url: "/dashboard/platform",
        icon: "key",
        shortcut: ["g", "p"],
        items: [],
      },
      {
        title: "首页轮播",
        url: "/dashboard/carousels/home_ads",
        icon: "media",
        shortcut: ["g", "c"],
        items: [],
      },
    ],
  },
];
