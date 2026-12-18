# wuliuqi

五六七账号商城 monorepo，基于 Next.js、pnpm workspace 和 Turborepo。当前包含商城前台、管理端，以及买家帮助中心。

## 商品 CLI 和 AI Skill

从仓库根目录安装本地 Skill，或在 Skill 进入远端默认分支后从 GitHub 拉取。

```sh
npx skills add . --skill wuliuqi
npx skills add BINGWU2003/wuliuqi --skill wuliuqi
```

两种方式任选其一。Skill 可用于 Codex、Gemini CLI 等支持 Agent Skills 的客户端。它调用独立的 `wlq` 命令，安装说明和示例见 [CLI 使用指南](packages/cli/README.md) 和 [Skill 入口](skills/wuliuqi/SKILL.md)。

## 应用

- `apps/shop`：买家访问的 CODM 账号商城前台。
- `apps/admin`：管理端，包含账号、邮箱、轮播、计数器管理。
- `apps/docs`：公开买家帮助中心，使用本地 Markdown 和全文搜索。

## 主要包

- `@wuliuqi/db`：PostgreSQL Prisma schema、migration 和 Prisma Client 单例。
- `@wuliuqi/domain`：商城和管理端业务服务。
- `@wuliuqi/auth`：管理端密码校验和 HTTP-only Cookie JWT 会话。
- `@wuliuqi/storage`：服务端腾讯云 COS 上传封装。
- `@wuliuqi/validators`：Zod 请求校验。
- `@wuliuqi/types`：共享 API 和业务类型。
- `@wuliuqi/ui`：共享 shadcn 风格 React UI 组件。
- `@wuliuqi/eslint-config`：共享 ESLint 配置。
- `@wuliuqi/typescript-config`：共享 TypeScript 配置。

## 常用命令

```sh
pnpm install
pnpm --filter @wuliuqi/db generate

pnpm --filter shop dev
pnpm --filter admin dev
pnpm --filter docs dev

pnpm --filter shop build
pnpm --filter admin build
pnpm --filter docs build

pnpm --filter shop check-types
pnpm --filter admin check-types
pnpm --filter docs check-types

pnpm --filter shop lint
pnpm --filter admin lint
pnpm --filter docs lint
```

开发端口：

- `shop`：<http://localhost:3000>
- `admin`：<http://localhost:3001>
- `docs`：<http://localhost:3002>

## 主要路由

### `apps/shop`

- `/`：商城首页、轮播、搜索、筛选和账号卡片。
- `/account-section`：游戏账号分区入口。
- `/codm-account-page`：CODM 账号列表。
- `/codm-account-info?id=1`：账号详情和图片预览。
- `/guide`：CODM 引导内容。

### `apps/admin`

- `/accounts`：账号管理。
- `/emails`：邮箱管理。
- `/carousels/home_ads`：首页轮播管理。
- `/sequence-counters`：序号计数器。

### `apps/docs`

- `/docs`：买家帮助中心首页。

## 环境变量

按应用创建本地 `.env.local` 或 `.env`，只填当前服务需要的变量。

### 主业务 PostgreSQL

`shop` 和 `admin` 都读取 `DATABASE_URL`，并通过 `DATABASE_POOL_SIZE` 控制每个 Node 进程的 Prisma 主库连接池大小。普通 Node 生产环境默认值是 `5`，Vercel 环境默认值是 `1`。

如果主业务库使用 Supabase，推荐填写 **Connection Pooling / Transaction pooler** 连接串，也就是 pooler host 的 `6543` 端口：

```env
DATABASE_URL="postgresql://postgres.PROJECT_REF:PASSWORD@aws-REGION.pooler.supabase.com:6543/postgres?sslmode=require&pgbouncer=true"
DATABASE_POOL_SIZE="5"
DATABASE_POOL_TIMEOUT="20"
```

如果 Supabase pooler 显示 `pool_size: 15`，且 `shop` 和 `admin` 各运行一个 Node 进程，可以先设置 `DATABASE_POOL_SIZE=5`，两个进程合计最多使用 10 条连接。增加进程时，需要按各应用的进程数和连接池大小重新计算连接总数，避免触发 `EMAXCONNSESSION`。

### Vercel 部署

在 Vercel 项目的 Settings → Environment Variables 中设置以下变量。

```env
DATABASE_URL="postgresql://USER:PASSWORD@HOST:6543/DATABASE_NAME?sslmode=require&pgbouncer=true"
DATABASE_POOL_SIZE="1"
DATABASE_POOL_TIMEOUT="20"
```

Vercel 会并发启动多个 serverless function 实例，每个实例都有自己的 Prisma 连接池。Supabase pooler 只有 `pool_size: 15` 时，`DATABASE_POOL_SIZE=5` 仍可能被多个实例叠加打满；Vercel 建议先使用 `1`。修改环境变量后必须重新部署才会生效。

### `apps/shop/.env.local`

商城前台只需要主业务数据库：

```env
DATABASE_URL="postgresql://USER:PASSWORD@HOST:6543/DATABASE_NAME?sslmode=require&pgbouncer=true"
DATABASE_POOL_SIZE="5"
DATABASE_POOL_TIMEOUT="20"
```

### `apps/admin/.env.local`

管理端需要主业务 PostgreSQL、管理端会话密钥、COS 上传配置。

```env
DATABASE_URL="postgresql://USER:PASSWORD@HOST:6543/DATABASE_NAME?sslmode=require&pgbouncer=true"
DATABASE_POOL_SIZE="5"
DATABASE_POOL_TIMEOUT="20"
JWT_SECRET="replace-with-a-strong-secret"

COS_SECRET_ID="your-cos-secret-id"
COS_SECRET_KEY="your-cos-secret-key"
COS_BUCKET="your-bucket"
COS_REGION="ap-guangzhou"
# 可选，自定义 CDN 或公开访问域名
COS_PUBLIC_BASE_URL="https://example.com"
```

## 数据库初始化

主业务数据库由 `@wuliuqi/db` 和 Prisma migration 管理。执行 Prisma CLI 时，在 shell 中提供 PostgreSQL `DATABASE_URL`，或创建未提交的 `packages/db/.env`。

初始化或升级 PostgreSQL 主业务表：

```powershell
$env:DATABASE_URL="postgresql://USER:PASSWORD@HOST:6543/DATABASE_NAME?sslmode=require&pgbouncer=true"
pnpm --filter @wuliuqi/db migrate:deploy
pnpm --filter @wuliuqi/db generate
```
