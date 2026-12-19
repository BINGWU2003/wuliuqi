# @wuliuqi/auth

管理端认证包，负责管理员密码哈希/校验（`bcryptjs`）、HTTP-only Cookie JWT 会话签发与解析（`jose`），以及通过 `@wuliuqi/db` 验证当前管理员用户。

## 主要导出

- 入口 `@wuliuqi/auth`：`ADMIN_SESSION_COOKIE`、`SESSION_MAX_AGE_SECONDS`、`AuthError`、`hashPassword`、`verifyPassword`、`signSessionToken`、`verifySessionToken`、`loginWithPassword`、`getCurrentUser`、`requireAdmin`。
- 常量入口 `@wuliuqi/auth/constants`：`ADMIN_SESSION_COOKIE`、`SESSION_MAX_AGE_SECONDS`。

## 环境变量

生产环境必须设置 `JWT_SECRET`（兼容 `ADMIN_SESSION_SECRET`）；非生产环境未设置时回退为本地调试密钥。

## 常用命令

```sh
pnpm --filter @wuliuqi/auth check-types
```
