# @wuliuqi/domain

业务域服务包，封装商城前台、管理后台、闲鱼双向同步与开放平台的共用业务逻辑，对外错误统一抛出 `DomainError`（携带 `code` 与 HTTP `status`）。

## 能力范围

- **商城查询**：前台商品列表、详情、首页推荐与轮播配置（`shop-accounts`、`shop-carousels`）。
- **后台管理**：商品维护、统计、邮箱池与后缀、CODM 属性定义、自动序列号（`admin`、`codm-import`）。
- **闲鱼双向同步**：授权店铺、发布模板、直调写操作、Webhook 入队、增量/全量定时调度、同步日志与站内告警（`xianyu-sync`、`gateway`、`history`）。
- **开放平台**：OAuth 授权码/设备码、令牌轮换、审批流与 `/api/v1` 商品服务（`platform`、`open-products`）。

## 依赖关系

依赖 `@wuliuqi/db`、`@wuliuqi/xianyu`、`@wuliuqi/types` 和 `@wuliuqi/validators`。API 路由和页面应优先调用本包导出函数，以复用事务与联动校验。

## 常用命令

```sh
pnpm --filter @wuliuqi/domain check-types
pnpm --filter @wuliuqi/domain test
```
