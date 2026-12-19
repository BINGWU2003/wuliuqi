import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { CellTooltip } from "@/components/cell-tooltip";
import { formatSyncCursor, syncResultLabel } from "@/features/xianyu/constants";
import {
  formatDate,
  formatDisplayValue,
  formatPrice,
  isEmptyDisplayValue,
} from "./format";

it("空字段统一显示破折号，保留非空原文和有效的零值", () => {
  for (const value of [null, undefined, "", " \t\n　"]) {
    expect(formatDisplayValue(value)).toBe("—");
  }
  expect(formatDisplayValue(" ", "#123")).toBe("#123");
  expect(formatDisplayValue("  原文\n")).toBe("  原文\n");
  expect(formatDisplayValue(0)).toBe("0");
  expect(formatDisplayValue(false)).toBe("false");
  expect(formatDisplayValue("否")).toBe("否");
});

it("空属性列表使用占位，零值属性仍保留", () => {
  expect(isEmptyDisplayValue([])).toBe(true);
  expect(isEmptyDisplayValue([{ displayValue: "0" }])).toBe(false);
});

it("缺失金额和无效日期显示破折号，零元和时间戳 0 仍正常格式化", () => {
  expect(formatPrice(null)).toBe("—");
  expect(formatPrice(undefined)).toBe("—");
  expect(formatPrice(0)).toContain("0.00");
  for (const value of [null, undefined, "", "  ", "invalid", new Date(NaN)]) {
    expect(formatDate(value)).toBe("—");
  }
  expect(formatDate(0, { year: "numeric", timeZone: "UTC" })).toContain("1970");
});

it("空单元格不触发提示框，并支持自定义占位", () => {
  const render = (text: string, fallback?: string) =>
    renderToStaticMarkup(createElement(CellTooltip, { text, fallback }));
  expect(render("  ")).toMatch(/^<span[^>]*>—<\/span>$/);
  expect(render("", "待核对")).toContain("待核对");
});

it("闲鱼未扫描时使用占位，保留正常扫描时间和状态翻译", () => {
  expect(formatSyncCursor(0)).toBe("—");
  expect(formatSyncCursor(123)).toBe(new Date(123000).toLocaleString());
  expect(syncResultLabel(" ")).toBe("—");
  expect(syncResultLabel("done")).toBe("成功");
  expect(syncResultLabel("custom")).toBe("custom");
});
