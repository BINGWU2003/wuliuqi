# wuliuqi

五六七 CODM 账号商城 monorepo，基于 Next.js 16、pnpm workspace（Node.js 24 / pnpm 10）和 Turborepo。采用「闲鱼为核心（Xianyu-First）+ 本地前台扩展」架构，包含商城前台、管理后台、买家帮助中心、开放 API、CLI 与 AI Skill。

## 应用

- `apps/shop`：买家侧 CODM 账号商城前台（首页、专区、搜索、详情、CP 充值计算器、购买指南），端口 `3000`。
- `apps/admin`：管理后台（业务统计、商品管理、闲鱼店铺与同步日志、邮箱池与后缀、属性定义、首页轮播、开放平台），端口 `3001`。
- `apps/docs`：公开买家帮助中心（Fumadocs + 本地全文搜索），端口 `3002`。

## Workspace 包

- `@wuliuqi/db`：PostgreSQL Prisma schema、migration、Client 单例与数据库脚本。
- `@wuliuqi/domain`：商城、后台、闲鱼双向同步、开放平台与历史审计业务层。
- `@wuliuqi/xianyu`：服务端专用闲管家开放平台 SDK（签名、只读预检、发布与 Webhook 验签）。
- `@wuliuqi/auth`：管理端密码校验与 HTTP-only Cookie JWT 会话。
- `@wuliuqi/storage`：服务端腾讯云 COS 上传与 STS 临时凭证签发。
- `@wuliuqi/validators`：Zod 请求与表单校验。
- `@wuliuqi/types`：跨端共享 API 与业务类型。
- `@wuliuqi/api-client`：开放平台 `/api/v1` 私有 TypeScript 客户端（由 CLI 打包内联）。
- `wuliuqi-cli`：命令行工具（提供 `wlq` / `wuliuqi`），使用 `tsdown` 构建。
- `@wuliuqi/ui`：共享 React UI 组件与主题工具。
- `@wuliuqi/utils`：浏览器图片压缩/水印下载与 CODM 属性解析工具。

## 文档索引

- [商品发布与模板管理设计](docs/xianyu-publication-design.md) · [技术设计与六阶段实施计划](docs/xianyu-publication-implementation.md) · [迁移与验收说明](docs/xianyu-publication-rollout.md)
- [闲鱼同步与前台扩展架构设计](docs/xianyu-sync-design.md)：Xianyu-First 数据模型、双向同步与前台联动规则。
- [闲鱼同步、AI 与开放平台运维参考](docs/xianyu.md)：环境变量、AI 属性提取、Webhook / Cron 配置、开放 API 与预检测试。
- [CLI 使用指南](packages/cli/README.md) · [AI Skill 入口](skills/wuliuqi/SKILL.md)
- [买家帮助中心说明](docs/docs-ui.md) · [旧业务下线记录](maintenance/retire/README.md)

## CLI 与 AI Skill

```sh
# 安装本地或远端 Agent Skill（适用于 Codex、Gemini CLI 等）
npx skills add . --skill wuliuqi
npx skills add BINGWU2003/wuliuqi --skill wuliuqi
```

Skill 通过独立的 `wlq` 命令操作后台，安装与登录方式见 [CLI 使用指南](packages/cli/README.md)。

## 快速开始与常用命令

第三方依赖版本统一维护在 [pnpm-workspace.yaml](pnpm-workspace.yaml) 的默认 `catalog` 中（严格模式），内部包使用 `workspace:*`。更新依赖后运行 `pnpm install` 并提交锁文件。

```sh
# 1. 启动本地 PostgreSQL（可选，见 docker-compose.yml）
docker compose up -d

# 2. 安装依赖（postinstall 会自动执行 prisma generate）并执行迁移
pnpm install
pnpm --filter @wuliuqi/db migrate:deploy

# 3. 启动开发服务（shop: 3000 / admin: 3001 / docs: 3002）
pnpm --filter shop dev
pnpm --filter admin dev
pnpm --filter docs dev

# 4. 构建（单独打包 CLI 时 tsdown 会内联 @wuliuqi/api-client）
pnpm build
pnpm --filter wuliuqi-cli build

# 5. 全仓质量检查（CI 必检）
pnpm lint          # Oxlint 类型感知检查，警告即失败（自动修复用 pnpm lint:fix）
pnpm fmt:check     # Oxfmt 格式检查（格式化用 pnpm fmt）
pnpm knip          # 未使用文件/依赖/导出检查（手动脚本入口需在 knip.json 声明）
pnpm check-types   # 全仓类型检查
pnpm test          # 全仓单测
```

共享 TypeScript 选项位于 [tsconfig.base.json](tsconfig.base.json)，各应用和包通过各自的 `tsconfig.json` 维护路径与 Next.js 配置。

## 主要路由

- **shop**：`/`（首页）、`/collections/[game]`（游戏专区）、`/accounts/[game]/[id]`（账号详情）、`/search`（搜索）、`/recharge`（CP 充值计算器）、`/guide`（购买指南）。
- **admin**：`/auth/sign-in`（登录）、`/dashboard/overview`（业务统计）、`/dashboard/accounts`（商品管理）、`/dashboard/xianyu/shops`（店铺管理）、`/dashboard/xianyu/sync`（同步日志）、`/dashboard/emails`（邮箱列表）、`/dashboard/emails/postfixes`（邮箱后缀）、`/dashboard/attribute-definitions`（属性定义）、`/dashboard/carousels/home_ads`（首页轮播）、`/dashboard/platform`（开放平台）、`/cli/authorize`（CLI 授权页）。
- **docs**：`/docs`（买家帮助中心）。

## 环境变量与部署

各应用按需创建本地 `.env.local` 或 `.env`（具体变量见 [apps/shop/README.md](apps/shop/README.md)、[apps/admin/README.md](apps/admin/README.md) 与 [docs/xianyu.md](docs/xianyu.md)）。

### PostgreSQL 连接池

`shop` 与 `admin` 共用 `DATABASE_URL`，通过 `DATABASE_POOL_SIZE` 和 `DATABASE_POOL_TIMEOUT`（默认 `20`）控制 Prisma 连接池：

- 使用 Supabase 时，应用运行时推荐 **Transaction pooler**（`6543` 端口 + `pgbouncer=true`）。
- 普通 Node 生产环境 `DATABASE_POOL_SIZE` 默认 `5`；**Vercel 部署建议设为 `1`**，避免多实例叠加触发 `EMAXCONNSESSION`。

### Vercel 生产迁移检查

`apps/admin` 与 `apps/shop` 的 `build` 脚本均会在 `next build` 前执行 `packages/db/scripts/deploy-migrations.mjs`：

- 生产构建仅执行 `prisma migrate status`。存在待应用迁移或校验失败时停止构建。商品镜像的迁移需在维护窗口内单独执行，详见[上线手册](docs/xianyu-rollout.md)。
- 勿在 Vercel 项目设置中将 Build Command 覆盖为 `next build`，且需保持系统环境变量自动注入开启。
- 对于 `*.pooler.supabase.com:6543`，迁移子进程会自动切换至同主机 `5432` 会话端口并移除 `pgbouncer` 参数；如需指定其他直连串，可仅为 Production 设置 `MIGRATION_DATABASE_URL`。
- 修改 schema 时务必同步提交 `packages/db/prisma/migrations`。迁移失败时先用会话连接运行 `pnpm --filter @wuliuqi/db prisma migrate status` 排查。
