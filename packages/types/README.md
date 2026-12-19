# @wuliuqi/types

跨应用与子包共享的纯 TypeScript 类型定义（不包含运行时校验逻辑）。

## 类型范围

- `api`：通用响应 `ApiResponse` 与分页 `Pagination`。
- `account` / `shop-filter` / `game`：商城商品、后台商品、游戏常量与筛选条件。
- `attribute` / `email` / `carousel` / `user` / `upload`：属性定义、邮箱池、轮播、管理员用户与上传凭证/结果。

## 常用命令

```sh
pnpm --filter @wuliuqi/types check-types
```
