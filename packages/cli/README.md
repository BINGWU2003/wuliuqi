# wuliuqi-cli

五六七商品管理命令行工具，需要 Node.js 24+，提供等价命令 `wlq` 和 `wuliuqi`。

## 安装与构建

```sh
# 仓库内本地构建并打包安装
pnpm --filter wuliuqi-cli pack --pack-destination dist
npm install -g ./dist/wuliuqi-cli-0.1.0.tgz

# 发布至 npm 后可直接安装
npm install -g wuliuqi-cli
```

## 登录与权限

默认连接 `https://wuliuqi-admin.vercel.app`，可用 `--server <HTTPS 根地址>` 指定其他后台（本机开发允许 HTTP 回环地址）。

```sh
wlq login                 # 浏览器授权登录（无桌面时加 --no-browser）
wlq login --device        # 远程终端设备码登录
wlq login --configure     # 重新选择权限
wlq login --private       # 预选成本价与绑定邮箱读取权限
wlq whoami --json         # 查看当前后台、管理员与权限
wlq logout                # 撤销当前设备并退出
```

兼容 `wlq auth login|status|logout`。默认授予查看商品、店铺、创建编辑、发布上下架、上传和同步权限；成本价、绑定邮箱、改价、批量和删除需额外勾选，后三项仍须本人在网页审批。凭证以未加密形式保存在 `~/.wuliuqi/session.json`，切勿共享。

## 常用命令

```sh
# 店铺与同步
wlq shop list --json
wlq sync status --json
wlq sync run --json
wlq sync run --full --json

# 商品查询与图片上传
wlq product list --tab pending_shop --shop 8001 --keyword CODM --sort latest --page 1 --limit 20 --json
wlq product get 42 --json
wlq image upload ./cover.jpg --json

# 商品创建、编辑、上下架与删除
wlq product create --file product.json --json
wlq product edit 42 --version "$VERSION" --file patch.json --json
wlq product publish 42 --version "$VERSION" --json
wlq product unpublish 42 --version "$VERSION" --json
wlq product delete 42 --version "$VERSION" --json

# 批量预览、提交与审批查询
wlq product batch --file changes.json --json
wlq product batch --file changes.json --submit --json
wlq product approval "$APPROVAL_ID" --json
```

### 参数与数据说明

- **列表筛选**：`--tab` 支持 `all|listed|shop|pending_shop|offline|sold|ignored`；`--shop` 为授权店铺 ID；`--status` 为 `1`（在售）/ `2`（下架或草稿）/ `3`（已售）；`--sort` 为 `latest|price_asc|price_desc`；每页最多 `100`。
- **图片上传**：支持 JPEG/PNG/GIF/WebP（单张最大 10 MiB），申请临时凭证直传腾讯云 COS 并返回 URL。
- **新建（`product.json`）**：须指定已保存发布模板的授权店铺 `shopId`，默认 `publishNow: false`（建草稿）且 `showInShop: false`（不在前台展示）；`email`、`costPrice`、`attributes` 均可选。

```json
{
  "shopId": "8001",
  "title": "示例商品",
  "description": "商品纯文本描述",
  "price": 128,
  "images": ["https://example.com/cover.jpg"],
  "publishNow": false,
  "showInShop": false,
  "attributes": { "mythic_skins": 5 }
}
```

- **编辑与删除**：`--version` 取自最新 `product get`；`--file -` 可从标准输入读取 UTF-8 JSON。仅改本地扩展字段（`showInShop`、`ignored`、`attributes`、`costPrice`、`email`）直接落库；改公开字段实时调用闲管家接口。删除仅支持闲管家草稿/待发布商品，已上架或 App 下架商品请在闲鱼 App 删除或编辑 `{"ignored": true}` 隐藏。
- **批量与审批**：`changes` 含 1~20 个不重复商品（支持 `edit` / `delete`），不带 `--submit` 仅做只读预览。改价、删除与批量提交返回 `approval`，须本人在 10 分钟内打开 `approval.url` 确认；`applied` 表示后台已执行。

## 输出与退出码

`--json` 向标准输出打印单个 JSON 值，登录提示写入标准错误。退出码：`0` 请求成功（可能待网页审批）、`1` 网络或服务异常、`2` 参数或输入错误、`3` 需重新登录、`4` 版本或业务冲突。写入超时后应先回查详情再决定是否重试。

## 商品模板与发布恢复

`wlq shop templates --shop 8001` 查询同店可用模板。建品 JSON 支持 `templateId`、`templateVersion` 和游戏属性 `attributes`。不指定模板时使用该店默认模板，售价和成本按元传入，缺省保存闲管家草稿。创建时不接受 `merchant`、库存或其他平台配置覆盖。

`wlq product create --file product.json --request-id <UUID>` 为一次创建指定请求号。省略时客户端自动生成。超时先执行 `wlq product progress --request-id <UUID>`，不要更换请求号重复创建。`wlq product progress` 列出本设备待处理操作。

`wlq product resume <操作ID> --file recovery.json` 中的操作 ID 取自进度返回的 `id`。本地保存阶段传 `{}` 保留原输入，传 `{"email":null}` 放弃绑定，或传授权的新邮箱。上架待确认时传 `{"verifyOnly":true}` 只核实。确认待上架后传 `{}` 恢复原请求。创建结果未知时，先人工核实同店草稿，传 `{"productId":"已核实的数字商品号"}` 关联。服务端不能确认归属时继续阻断。
