# @wuliuqi/utils

跨应用复用的无状态轻量工具函数包。

## 导出路径

- `@wuliuqi/utils/browser/image-compress`：浏览器端图片压缩（跳过 GIF 与非图片，失败时回退原文件）。
- `@wuliuqi/utils/browser/image-download`：浏览器端图片加水印下载。
- `@wuliuqi/utils/codm-attributes`：从 CODM 标题/描述提取神话、传说皮肤数量等规则属性。

> `browser/*` 仅适用于浏览器环境，勿在纯服务端运行时直接调用。

## 常用命令

```sh
pnpm --filter @wuliuqi/utils check-types
```
