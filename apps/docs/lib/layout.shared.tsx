import type { BaseLayoutProps } from "fumadocs-ui/layouts/shared";
export function baseOptions(): BaseLayoutProps {
  return {
    nav: { title: "五六七手游店 · 帮助中心" },
    links: [{ text: "买家指南", url: "/docs" }],
  };
}
