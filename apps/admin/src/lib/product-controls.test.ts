import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import {
  BeijingDateTime,
  Choice,
} from "@/features/accounts/components/product-controls";
it("使用系统下拉、日历与时分选择器展示北京时间", () => {
  const html = renderToStaticMarkup(
    createElement(BeijingDateTime, {
      label: "实际成交时间",
      required: true,
      value: "2026-12-19T09:05",
      onChange: () => {},
    }),
  );
  expect(html).toContain("2026-12-19");
  expect(html).toContain("09时");
  expect(html).toContain("05分");
  expect(html).not.toContain("datetime-local");
  expect(html).not.toContain("<select");
});
it("展示所选状态名，支持空选项", () => {
  const html = renderToStaticMarkup(
    createElement(Choice, {
      label: "发布状态",
      value: "3",
      options: [
        { value: "", label: "请选择" },
        { value: "3", label: "销售中" },
      ],
      onChange: () => {},
    }),
  );
  expect(html).toContain("销售中");
  expect(html).toContain("select-trigger");
  expect(html).not.toContain("<select");
});
