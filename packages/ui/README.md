# @wuliuqi/ui

共享 React UI 组件与工具库（基于 Radix UI、Base UI、Tailwind CSS、lucide-react、sonner）。

## 导出路径

- `@wuliuqi/ui/components/*`：`button`、`card`、`dialog`、`alert-dialog`、`select`、`tabs`、`table`、`sheet`、`popover`、`command`、`calendar`、`date-range-picker`、`image-lightbox`、`sonner`、`theme-toggle` 等展示组件。
- `@wuliuqi/ui/lib/*`：样式合并（`utils` 中的 `cn`）、主题工具（`theme`）、弹窗交互（`modal-interactions`、`use-scroll-lock`）。
- 兼容入口：`@wuliuqi/ui/button`、`@wuliuqi/ui/card`、`@wuliuqi/ui/code`。

## 常用命令

```sh
pnpm --filter @wuliuqi/ui check-types
pnpm --filter @wuliuqi/ui generate:component
```
