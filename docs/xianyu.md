# 闲鱼同步、AI 与开放平台运维参考

新建普通商品使用同店商品模板，见[发布操作与恢复](./xianyu-publication-rollout.md)。商品镜像切换、回滚及隔离演练见[上线手册](./xianyu-rollout.md)。商品和发布状态分别查询 `product_status` 与 `publish_status`，`sold` 仅筛选有效成交。旧 `status` 和 `tab` 仅用于兼容，勿与官方状态条件混用。删除受理后保留本地资料并只读回查。

架构与业务规则见 [闲鱼同步架构设计](./xianyu-sync-design.md)；命令行用法见 [CLI 使用指南](../packages/cli/README.md) 与 [Skill 入口](../skills/wuliuqi/SKILL.md)。

## 环境变量

均配置在管理后台（`apps/admin`）服务端环境中，**严禁**使用公开变量前缀或在客户端/日志中暴露。

### 闲管家与同步

```env
APP_KEY="your-xianyu-app-key"
APP_SECRET="your-xianyu-app-secret"
# 写入总开关：默认关闭（仅允许只读查询与同步）；核验店铺模板后再设为 true
XIANYU_WRITE_ENABLED="false"
# 可选：推送回调地址，与闲管家后台配置保持一致
XIANYU_NOTIFY_URL="https://your-admin.example.com/api/xianyu/webhook"
# 定时同步接口鉴权密钥
CRON_SECRET="replace-with-a-strong-secret"
```

### AI 属性提取（可选）

后台属性提取遵循「本地规则优先、AI 补全缺失字段」，使用 Vercel AI SDK（`apps/admin/src/lib/ai-model.ts`），单次超时 15 秒，输出经 Zod 校验。仅在点击 AI 提取且存在缺失属性时，发送公开标题、描述与待补字段定义。

| `AI_PROVIDER` | 请求协议                     | `AI_BASE_URL` 默认值                               | 自动追加路径                       |
| ------------- | ---------------------------- | -------------------------------------------------- | ---------------------------------- |
| `openai`      | OpenAI 兼容 Chat Completions | `https://api.openai.com/v1`                        | `/chat/completions`                |
| `anthropic`   | Anthropic Messages           | `https://api.anthropic.com/v1`                     | `/messages`                        |
| `gemini`      | Gemini GenerateContent       | `https://generativelanguage.googleapis.com/v1beta` | `/models/{模型名}:generateContent` |

```env
AI_PROVIDER="openai"
AI_BASE_URL="https://gateway.example.com/v1"
AI_MODEL="your-model-id"
AI_API_KEY="your-api-key"
```

- 填写服务商基础地址（含版本路径），不要重复拼接最终路径。自定义 OpenAI 兼容地址会自动省略 `response_format` 以兼容第三方网关。
- 远端必须使用 HTTPS；本机 OpenAI 兼容服务允许 `http://127.0.0.1:11434/v1` 且可省略密钥（仅本地开发有效）。
- 四个通用变量均未设置时，回退使用旧变量 `GEMINI_API_KEY` 与 `GEMINI_CHAT_MODEL`；一旦任一通用变量有值，不会向新服务发送旧密钥。

## Webhook 与定时调度

- **Webhook**（`POST /api/xianyu/webhook`）：按原文验签、校验 300 秒时间窗、以原文 SHA-256 去重后快速应答并入队详情回查。反向代理与监控需对查询串脱敏。
- **定时任务**（`POST /api/xianyu/cron`）：使用 `Authorization: Bearer <CRON_SECRET>` 鉴权。数据库租约串行领任务，每轮最多处理 40 项（18 秒后停止领取），失败从 30 秒指数退避，真实请求共享数据库限速（最小间隔 110ms，单接口每日 10 万次配额）。
- **上线顺序**：执行数据库迁移 → 部署后台（保持 `XIANYU_WRITE_ENABLED=false`）→ 同步并核对店铺及发布模板 → 配置 Webhook 与定时任务 → 开启写入与自动同步。

Supabase 启用 `pg_cron`、`pg_net`、`vault` 后，在 Vault 写入 `xianyu_cron_url`（完整 HTTPS `/api/xianyu/cron`）和 `xianyu_cron_secret`（与 `CRON_SECRET` 相同）：

```sql
select cron.schedule('xianyu-sync', '* * * * *', $job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'xianyu_cron_url'),
    headers := jsonb_build_object('Authorization', 'Bearer ' ||
      (select decrypted_secret from vault.decrypted_secrets where name = 'xianyu_cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
$job$);
```

## 开放平台（`/api/v1`）

后台管理入口为 `/dashboard/platform`（成员管理、授权设备、权限编辑与撤销、最近审计记录）。所有成员均为管理员；Web 管理接口要求登录 Cookie + 同源 Origin，开放接口独立使用 `Bearer` 设备令牌。

### 授权与权限

- 公共客户端 `client_id = wuliuqi-cli`（无客户端密钥），服务端仅保存令牌与一次性码的 SHA-256 摘要。
- **本机登录**：浏览器授权码 + PKCE S256，打开 `/cli/authorize`（回调 `http://127.0.0.1:<1024-65535>/callback`，授权码 2 分钟有效）；已有有效会话可通过 `POST /api/v1/oauth/prepare` 在 5 分钟内复用一次。
- **远程登录**：设备码流程（`POST /api/v1/oauth/device`），10 分钟有效，按间隔轮询 `POST /api/v1/oauth/token`。
- **令牌生命周期**：Access Token 15 分钟有效；Refresh Token 30 天有效且刷新即轮换；`POST /api/v1/oauth/revoke` 或后台可即时撤销设备及未完成审批。
- **权限项**：默认授予 `products`、`shops`、`edit`、`publish`、`upload`、`sync`；`cost`、`email`、`price`、`batch`、`delete` 需单独勾选，且修改权限会作废待审批请求。

### 核心接口

完整 OpenAPI 3.1 契约位于 `GET /api/v1/openapi.json`（路径均相对 `/api/v1`）：

| 方法与路径                             | 说明                                                                                                                                           |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /me`                              | 当前设备、管理员编号与实际权限列表                                                                                                             |
| `GET /products` / `GET /products/{id}` | 商品列表与详情（支持 `tab`、`shop_id`、`sync_state`、`keyword`、`status`、`sort`、分页每页最多 100）                                           |
| `GET /templates?shopId=…`              | 按店铺列出通过校验的模板，需 `shops` 权限                                                                                                      |
| `GET /publications`                    | 按设备查询未完成的请求，带 `requestId` 可查指定请求，需 `edit` 权限                                                                            |
| `POST /publications/{id}/resume`       | 按原操作继续保存、核实进度或重试上架，复验设备和字段权限                                                                                       |
| `POST /products`                       | 新建闲管家商品（指定 `shopId`，可传 `templateId`、`templateVersion`、`requestId`，默认草稿 `publishNow: false`、前台隐藏 `showInShop: false`） |
| `PATCH /products/{id}`                 | 提交 `version` 与 `patch`；仅改扩展字段直落库，改公开字段直调闲管家；涉及改价进入网页审批                                                      |
| `DELETE /products/{id}`                | 提交 `version`，经网页审批后删除闲管家草稿/待发布商品（已发布商品不可 API 删除，可改 `ignored: true`）                                         |
| `POST /products/batch`                 | 1~20 条不重复商品的批量 `edit`/`delete`，始终返回 HTTP 202 与审批链接                                                                          |
| `GET /approvals/{id}`                  | 查询审批状态（`pending` / `processing` / `partial` / `failed` / `applied` / `rejected` / `expired` / `revoked`，仅申请设备可读）               |
| `GET /shops`                           | 查询授权店铺列表                                                                                                                               |
| `GET /sync` / `POST /sync`             | 查询同步状态，或手动触发 `incremental` / `full` 扫描                                                                                           |
| `POST /images`                         | 申请单张图片（最大 10 MiB）的腾讯云 COS 临时上传凭证                                                                                           |

> 改价、删除与所有批量操作均返回 HTTP `202` 与 `approval.url`，须由授权本人在 10 分钟内于网页核对变更并确认；期间任一商品版本变化会阻止整批执行。

## 测试与只读预检

```sh
# 全仓单元测试（含 @wuliuqi/xianyu、@wuliuqi/domain、@wuliuqi/api-client、wuliuqi-cli、admin、shop）
pnpm test

# 使用真实 APP_KEY / APP_SECRET 执行闲管家只读预检（不写库、不提交发布，不随 CI 自动执行）
pnpm --filter @wuliuqi/xianyu preflight:readonly
```
