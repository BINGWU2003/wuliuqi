# @wuliuqi/db

主业务 PostgreSQL 数据库包，维护 Prisma schema、migrations、运行时 Prisma Client 单例与数据库脚本。

## 目录与核心表

- `prisma/schema.prisma` & `prisma/migrations/`：PostgreSQL 结构与迁移历史。
- `src/client.ts`：Prisma Client 单例（按环境变量附加连接池参数）。
- `scripts/deploy-migrations.mjs`：Vercel 生产构建仅校验迁移状态。镜像切换须单独安排维护窗口并授权执行。
- `scripts/reconcile-email-bind-status.mjs`：巡检并修复 `codm_emails.bind_status` 与 `xianyu_product_records` 的绑定一致性。

核心业务表（均已启用 PostgreSQL RLS，仅服务端 Prisma 访问，不对 PostgREST 暴露）：

- **商品与闲鱼同步**：`xianyu_products`、`xianyu_shops`、`xianyu_publish_templates`、`xianyu_sync`、`xianyu_tasks`、`xianyu_sync_logs`、`xianyu_alerts`、`xianyu_quota`。
- **商城与后台基础**：`codm_emails`、`game_email_postfixes`、`game_attribute_definitions`、`carousels`、`sequence_counters`、`users`。
- **开放平台**：`api_devices`、`api_approvals`、`api_audits`。

## 环境变量

- **应用运行时**：配置 `DATABASE_URL`（Supabase 推荐 `6543` 端口 Transaction pooler + `pgbouncer=true`），可选 `DATABASE_POOL_SIZE`（Node 默认 `5`，Vercel 建议 `1`）和 `DATABASE_POOL_TIMEOUT`（默认 `20`）。
- **执行迁移**：需使用直连或会话端口（`5432`，不带 `pgbouncer=true`）；Vercel Production 可单独提供 `MIGRATION_DATABASE_URL`。
- 维护脚本优先读取当前 shell 环境变量，其次尝试读取根 `.env` 和 `apps/admin/.env`。

镜像结构与迁移演练见[上线手册](../../docs/xianyu-rollout.md)。

## 常用命令

```sh
pnpm --filter @wuliuqi/db generate                              # 生成 Prisma Client（postinstall 自动执行）
pnpm --filter @wuliuqi/db migrate:dev                           # 开发库生成并应用迁移（勿对生产库使用）
pnpm --filter @wuliuqi/db migrate:deploy                        # 应用已提交的迁移（生产/远程库）
pnpm --filter @wuliuqi/db prisma migrate status                 # 查看迁移状态
pnpm --filter @wuliuqi/db db:pull                               # 反向拉取结构（谨慎使用）
pnpm --filter @wuliuqi/db check-types                           # 类型检查
pnpm --filter @wuliuqi/db fix:email-bind-status                 # 邮箱绑定巡检（dry-run）
pnpm --filter @wuliuqi/db fix:email-bind-status -- --write      # 修复不一致的 bind_status
```
