# shop

买家侧 CODM 账号商城前台，提供首页轮播、游戏专区筛选、全站搜索、账号详情、水印图片预览下载、CP 充值计算器与购买指南。本地开发端口 `3000`。

## 主要路由

- `/`：首页、轮播与最新上架账号。
- `/collections/[game]`：游戏专区列表（支持价格区间、排序、神话/传说皮肤等动态属性筛选）。
- `/accounts/[game]/[id]`：账号详情页与实拍图预览。
- `/search`：全站搜索。
- `/recharge`：CODM 国际服 CP 充值计算器。
- `/guide`：选购与交易指南。

## 环境变量

在 `apps/shop/.env.local` 配置主业务库（Vercel 部署建议将 `DATABASE_POOL_SIZE` 设为 `1`）：

```env
DATABASE_URL="postgresql://USER:PASSWORD@HOST:6543/DATABASE_NAME?sslmode=require&pgbouncer=true"
DATABASE_POOL_SIZE="5"
DATABASE_POOL_TIMEOUT="20"
```

## 常用命令

```sh
pnpm --filter shop dev
pnpm --filter shop test
pnpm --filter shop check-types
pnpm --filter shop build
```
