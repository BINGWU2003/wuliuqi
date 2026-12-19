import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { withNuqsTestingAdapter } from "nuqs/adapters/testing";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { XianyuAlertsBell } from "@/components/layout/xianyu-alerts-bell";
import { navGroups } from "@/config/nav-config";
import { XianyuSyncDetailsView } from "@/features/xianyu/components/xianyu-sync-details-view";
import { XianyuSyncView } from "@/features/xianyu/components/xianyu-sync-view";
import { overviewKey } from "@/features/xianyu/components/use-sync-overview";
import {
  legacySyncHref,
  syncDetailHrefs,
} from "@/features/xianyu/sync-navigation";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams("account=1234"),
}));

function render(
  section: "alerts" | "tasks" | "logs" | "bell",
  searchParams = "",
) {
  const client = new QueryClient();
  client.setQueryData(overviewKey, {
    alerts: { count: 24 },
    options: { enabled: true },
    writeEnabled: true,
    queued: 1,
    verifyingCount: 2,
    failedCount: 3,
    cursor: 0,
    fullDay: "",
  });
  client.setQueryData(["xianyu", "alerts"], { count: 24 });
  for (const view of Object.keys(syncDetailHrefs)) {
    client.setQueryData(["xianyu", "details", view, 1, 20], {
      count: 0,
      list: [],
    });
  }
  const element =
    section === "logs"
      ? createElement(XianyuSyncView)
      : section === "bell"
        ? createElement(XianyuAlertsBell)
        : createElement(XianyuSyncDetailsView, { section });
  const html = renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client },
      createElement(withNuqsTestingAdapter({ searchParams }), null, element),
    ),
  );
  client.clear();
  return html;
}

it("侧栏提供三个独立菜单，铃铛直达待处理提醒", () => {
  const menus = navGroups
    .flatMap((group) => group.items)
    .find((item) => item.title === "闲鱼运营")?.items;
  expect(menus).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        title: "站内提醒",
        url: "/dashboard/xianyu/alerts",
      }),
      expect.objectContaining({
        title: "同步任务",
        url: "/dashboard/xianyu/tasks",
      }),
      expect.objectContaining({
        title: "同步日志",
        url: "/dashboard/xianyu/sync",
      }),
    ]),
  );
  const bell = render("bell");
  expect(bell).toContain('href="/dashboard/xianyu/alerts"');
  expect(bell).toContain("24 条待处理");
});

it("同步日志保留商品查询和三个快捷链接，移除混合下拉", () => {
  const html = render("logs", "?account=1234");
  expect(html).toContain('value="1234"');
  for (const url of [
    syncDetailHrefs.alerts,
    syncDetailHrefs.verifying,
    syncDetailHrefs.failed,
  ]) {
    expect(html).toContain(`href="${url}"`);
  }
  expect(html).not.toContain("切换同步视图");
  expect(html).not.toContain("全部提醒");
});

it.each([
  ["alerts", "", "暂无待处理提醒"],
  ["alerts", "?tab=allAlerts", "暂无站内提醒"],
  ["alerts", "?tab=failed", "暂无待处理提醒"],
  ["tasks", "", "暂无同步任务记录"],
  ["tasks", "?tab=verifying", "暂无等待闲鱼确认的商品"],
  ["tasks", "?tab=failed", "暂无同步失败的任务"],
  ["tasks", "?tab=allAlerts", "暂无同步任务记录"],
] as const)("%s 只展示本菜单的筛选和数据 %s", (section, search, empty) => {
  const html = render(section, search);
  expect(html).toContain(empty);
  expect(html).toContain("<table");
  expect(html.includes("全部提醒")).toBe(section === "alerts");
  expect(html.includes("全部任务")).toBe(section === "tasks");
  expect(html.includes("同步设置")).toBe(section === "tasks");
  expect(html).not.toContain("切换同步视图");
});

it("旧链接按菜单跳转，保留明细分页，商品日志查询留在原页面", () => {
  expect(legacySyncHref("tab=alerts", "")).toBe(syncDetailHrefs.alerts);
  expect(legacySyncHref("tab=allAlerts", "")).toBe(syncDetailHrefs.allAlerts);
  expect(legacySyncHref("tab=verifying", "")).toBe(syncDetailHrefs.verifying);
  expect(
    legacySyncHref("tab=failed&detailPage=2&detailLimit=10&account=1", ""),
  ).toBe("/dashboard/xianyu/tasks?tab=failed&detailPage=2&detailLimit=10");
  expect(legacySyncHref("", "#alerts")).toBe(syncDetailHrefs.alerts);
  expect(legacySyncHref("tab=logs", "#queue")).toBe(syncDetailHrefs.queue);
  expect(legacySyncHref("account=1234", "")).toBeNull();
  expect(legacySyncHref("tab=logs&account=1234", "")).toBeNull();
});
