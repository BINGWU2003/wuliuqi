# admin

五六七管理后台应用，负责业务统计、闲鱼商品与前台扩展管理、店铺模板与同步日志、邮箱池、属性定义、首页轮播与开放平台管理。本地开发端口 `3001`。

## 主要路由

- `/auth/sign-in`：管理员登录。
- `/dashboard/overview`：业务统计（库存、销售额、运营概览）。
- `/dashboard/accounts`：商品管理（闲鱼同步主表、前台展示开关、规则/AI 批量属性提取）。
- `/dashboard/xianyu/shops`：闲鱼授权店铺与发布模板管理。
- `/dashboard/xianyu/sync`：同步设置、日志与站内异常告警。
- `/dashboard/xianyu/operations`：单个商品的操作与同步历史。
- `/dashboard/emails` & `/dashboard/emails/postfixes`：邮箱池与邮箱后缀管理。
- `/dashboard/attribute-definitions`：CODM 动态属性定义。
- `/dashboard/carousels/home_ads`：首页轮播管理。
- `/dashboard/platform`：开放平台（成员、授权设备、审计记录）。
- `/cli/authorize`：CLI 浏览器登录与审批确认页。

## 环境变量

在 `apps/admin/.env.local`（或 `.env`）按需配置：

```env
# PostgreSQL（Vercel 部署建议 DATABASE_POOL_SIZE="1"）
DATABASE_URL="postgresql://USER:PASSWORD@HOST:6543/DATABASE_NAME?sslmode=require&pgbouncer=true"
DATABASE_POOL_SIZE="5"
DATABASE_POOL_TIMEOUT="20"

# 管理端会话密钥（兼容 ADMIN_SESSION_SECRET）
JWT_SECRET="replace-with-a-strong-secret"

# 腾讯云 COS（浏览器直传）
COS_SECRET_ID="your-cos-secret-id"
COS_SECRET_KEY="your-cos-secret-key"
COS_BUCKET="your-bucket"
COS_REGION="ap-guangzhou"
# 可选：自定义 CDN 或公开域名
COS_PUBLIC_BASE_URL="https://example.com"
```

- 图片上传走浏览器直传 COS：Bucket 需配置 CORS（允许生产与本地 admin 域名，`PUT` / `OPTIONS` 及上传请求头），密钥需具备 STS 临时凭证签发与目标 Bucket `PutObject` 权限。
- 闲管家凭证（`APP_KEY`、`APP_SECRET`、`XIANYU_WRITE_ENABLED`、`XIANYU_NOTIFY_URL`、`CRON_SECRET`）与可选 AI 属性解析变量配置见 [闲鱼同步运维参考](../../docs/xianyu.md)。

## 常用命令

```sh
pnpm --filter admin dev
pnpm --filter admin test
pnpm --filter admin check-types
pnpm --filter admin build
```
