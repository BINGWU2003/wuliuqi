import {
  Activity,
  AtSign,
  BarChart3,
  BookOpen,
  Hash,
  Images,
  Mail,
  PackageSearch,
  Settings,
  SlidersHorizontal,
  type LucideIcon,
} from "lucide-react";

export type StudioNavItem = {
  href: string;
  label: string;
  description: string;
  icon: LucideIcon;
  keywords: string[];
};

export type StudioNavGroup = {
  id: string;
  label: string;
  items: StudioNavItem[];
};

export const STUDIO_NAV_GROUPS: StudioNavGroup[] = [
  {
    id: "operations",
    label: "核心运营",
    items: [
      {
        href: "/accounts",
        label: "账号管理",
        description: "管理 CODM 与三国杀账号库存、定价和上下架状态",
        icon: PackageSearch,
        keywords: ["accounts", "codm", "sanguosha", "账号", "库存", "商品"],
      },
      {
        href: "/attribute-definitions",
        label: "属性定义",
        description: "配置不同游戏的账号属性字段与筛选项",
        icon: SlidersHorizontal,
        keywords: ["attributes", "schema", "属性", "字段", "筛选"],
      },
      {
        href: "/emails",
        label: "邮箱管理",
        description: "维护游戏账号关联邮箱与绑定状态",
        icon: Mail,
        keywords: ["emails", "mail", "邮箱", "绑定"],
      },
      {
        href: "/emails/postfixes",
        label: "邮箱后缀",
        description: "管理常用邮箱域名后缀与快捷录入配置",
        icon: AtSign,
        keywords: ["postfixes", "suffix", "domain", "后缀", "域名"],
      },
    ],
  },
  {
    id: "analytics",
    label: "数据分析",
    items: [
      {
        href: "/statistics",
        label: "业务统计",
        description: "查看账号库存、销售金额与重点运营明细",
        icon: BarChart3,
        keywords: ["statistics", "revenue", "业务", "统计", "销售", "营收"],
      },
      {
        href: "/traffic-statistics",
        label: "流量统计",
        description: "查看商城账号详情访客、浏览与闲鱼点击趋势",
        icon: Activity,
        keywords: ["traffic", "analytics", "posthog", "流量", "访客", "点击"],
      },
    ],
  },
  {
    id: "content",
    label: "内容与工具",
    items: [
      {
        href: "/knowledge",
        label: "知识库",
        description: "维护帮助中心知识库、分类、文章、FAQ 与索引",
        icon: BookOpen,
        keywords: ["knowledge", "rag", "faq", "docs", "知识库", "文章"],
      },
      {
        href: "/carousels/home_ads",
        label: "首页轮播",
        description: "维护商城首页广告轮播图、排序与跳转链接",
        icon: Images,
        keywords: ["carousel", "banner", "ads", "轮播", "广告", "首页"],
      },
      {
        href: "/sequence-counters",
        label: "序号计数器",
        description: "查看、推进或重置账号业务序号当前值",
        icon: Hash,
        keywords: ["sequence", "counter", "序号", "计数器", "编号"],
      },
    ],
  },
];

export const STUDIO_SYSTEM_NAV_ITEM: StudioNavItem = {
  href: "/system",
  label: "系统总览",
  description: "查看全局配置与运营工具索引",
  icon: Settings,
  keywords: ["system", "settings", "overview", "系统", "总览", "工具"],
};

export const ALL_STUDIO_NAV_ITEMS: StudioNavItem[] = [
  ...STUDIO_NAV_GROUPS.flatMap((group) => group.items),
  STUDIO_SYSTEM_NAV_ITEM,
];

export function isStudioNavActive(pathname: string, href: string): boolean {
  if (href === "/emails") {
    if (pathname.startsWith("/emails/postfixes")) {
      return false;
    }

    return pathname === "/emails" || pathname.startsWith("/emails/");
  }

  if (href === "/carousels/home_ads") {
    return pathname.startsWith("/carousels");
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}

export type StudioBreadcrumb = {
  groupLabel: string;
  pageLabel: string;
  pageHref: string;
  subLabel?: string;
};

export function getStudioBreadcrumb(pathname: string): StudioBreadcrumb {
  if (pathname === "/system" || pathname.startsWith("/system/")) {
    return {
      groupLabel: "工作台",
      pageLabel: "系统总览",
      pageHref: "/system",
    };
  }

  for (const group of STUDIO_NAV_GROUPS) {
    for (const item of group.items) {
      if (isStudioNavActive(pathname, item.href)) {
        let subLabel: string | undefined;

        if (item.href === "/accounts") {
          if (pathname.endsWith("/codm/new")) {
            subLabel = "新建 CODM 账号";
          } else if (pathname.endsWith("/sanguosha/new")) {
            subLabel = "新建三国杀账号";
          } else if (pathname === "/accounts/new") {
            subLabel = "新建账号";
          } else if (pathname.endsWith("/edit")) {
            subLabel = "账号详情 / 编辑";
          }
        } else if (item.href === "/emails") {
          if (pathname === "/emails/new") {
            subLabel = "新建邮箱";
          } else if (pathname.endsWith("/edit")) {
            subLabel = "编辑邮箱";
          }
        }

        return {
          groupLabel: group.label,
          pageLabel: item.label,
          pageHref: item.href,
          subLabel,
        };
      }
    }
  }

  return {
    groupLabel: "核心运营",
    pageLabel: "账号管理",
    pageHref: "/accounts",
  };
}
