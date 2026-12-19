import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ACCOUNT_STATUS, XIANYU_REMOTE_STATUS } from "@wuliuqi/types";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { SyncRowActions } from "@/features/xianyu/components/sync-row-actions";
import { SyncDetailsTable } from "@/features/xianyu/components/sync-details-table";
import {
  checkAction,
  productAction,
  remoteChange,
  type SyncRow,
} from "@/features/xianyu/sync-actions";

function alertRow(prefix: string): Extract<SyncRow, { kind: "alert" }> {
  return {
    kind: "alert",
    id: prefix + "/7",
    localId: "7",
    productId: "1234",
    message: "测试提醒",
    acknowledged: false,
    updatedAt: "2026-12-19T10:20:00Z",
  };
}

function renderActions(row: SyncRow, writeEnabled = true) {
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client: new QueryClient() },
      createElement(SyncRowActions, { row, writeEnabled }),
    ),
  );
}

it.each([
  ["alerts", alertRow("stock"), "修改库存"],
  [
    "verifying",
    {
      kind: "verifying",
      id: "7",
      localId: "7",
      action: "edit",
      title: "商品一",
      updatedAt: "2026-12-19T10:20:00Z",
      productId: "1234",
      message: null,
    },
    "立即同步",
  ],
  [
    "failed",
    {
      kind: "task",
      id: "t",
      source: "push",
      state: "failed",
      attempts: 2,
      updatedAt: "2026-12-19T10:20:00Z",
      productId: "1234",
      message: "读取失败",
    },
    "重试同步",
  ],
] as const)("电脑版 %s 表格包含状态、操作和分页", (view, row, label) => {
  const client = new QueryClient();
  client.setQueryData(["xianyu", "details", view, 1, 20], {
    count: 21,
    list: [row],
  });
  const html = renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client },
      createElement(
        NuqsTestingAdapter,
        null,
        createElement(SyncDetailsTable, {
          view,
          viewSelector: null,
          writeEnabled: true,
        }),
      ),
    ),
  );
  const table = html.match(/<table\b[\s\S]*?<\/table>/)?.[0];
  expect(table).toContain("状态");
  expect(table).toContain("1234");
  expect(table).toContain(label);
  expect(html).toContain("共 21 条");
  client.clear();
});

it.each([
  ["stock", "修改库存"],
  ["sale", "补录成交信息"],
  ["urgent", "立即下架"],
  ["review", "确认成交状态"],
  ["history", "确认成交状态"],
  ["sync", "立即同步"],
  ["invalid", "立即同步"],
  ["task", "重试同步"],
])("按 %s 提醒类型展示图标及处理按钮", (prefix, label) => {
  const html = renderActions(alertRow(prefix));
  expect(html).toContain(label);
  expect(html).toContain("<svg");
  expect(html.includes("已知悉")).toBe(prefix !== "urgent");
  expect(html).not.toContain("去处理商品");
});

it("只读模式下禁用写入，缺少本地编号时不发起操作", () => {
  expect(renderActions(alertRow("stock"), false)).toContain("disabled");
  expect(renderActions(alertRow("urgent"), false)).toContain("闲鱼只读");
  const row = alertRow("stock");
  expect(productAction({ ...row, localId: undefined })).toBeNull();
  expect(productAction({ ...row, localId: "99999999999999999999" })).toBeNull();
});

it("状态已变化时阻止错改库存、重复下架或错误确认成交", () => {
  const row = {
    remoteStatus: XIANYU_REMOTE_STATUS.listed,
    stock: 4,
    syncState: "synced",
  } as const;
  expect(checkAction("stock", row)).toBeUndefined();
  expect(checkAction("stock", { ...row, stock: 1 })).toBeTruthy();
  expect(checkAction("stock", { ...row, saleId: "1" })).toBeTruthy();
  expect(checkAction("urgent", row)).toBeTruthy();
  expect(checkAction("urgent", { ...row, saleId: "1" })).toBeUndefined();
  expect(
    checkAction("urgent", { ...row, saleId: "1", syncState: "verifying" }),
  ).toBeTruthy();
  expect(checkAction("sale", row)).toBeTruthy();
  expect(checkAction("review", row)).toBeTruthy();
  expect(checkAction("review", { ...row, review: "down" })).toBeUndefined();
});

it("库存和下架只提交各自的字段，携带商品版本和闲鱼更新时间", () => {
  const row = {
    updatedAt: "2026-12-19T10:20:00Z",
    remoteUpdateTime: 1700000100,
  };
  const version = {
    version: row.updatedAt,
    expectedRemoteUpdateTime: row.remoteUpdateTime,
  };
  expect(remoteChange(row, { action: "stock", stock: 1 })).toEqual({
    ...version,
    merchant: { stock: 1 },
  });
  expect(remoteChange(row, { action: "urgent" })).toEqual({
    ...version,
    status: ACCOUNT_STATUS.unlisted,
  });
});
