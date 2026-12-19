# @wuliuqi/validators

基于 Zod 的运行时输入校验包，统一维护 API 查询参数、请求体、表单数据结构及其推导类型（跨表业务校验放在 `@wuliuqi/domain`）。

## 校验范围

- `account`：商品查询、创建、更新、售出与状态变更。
- `platform`：开放平台 OAuth 授权/令牌、`/api/v1` 商品/批量/上传/扫描与权限校验。
- `email` / `attribute` / `carousel` / `auth`：邮箱池与后缀、属性定义、轮播更新与管理员登录。
- 重导出常量：`ACCOUNT_STATUS`、`EMAIL_BIND_STATUS`、`GAME_KEYS`。

## 常用命令

```sh
pnpm --filter @wuliuqi/validators check-types
```
