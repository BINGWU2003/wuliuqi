# 五六七 CLI

需要 Node.js 24 或更高版本。安装包提供等价命令 `wlq` 和 `wuliuqi`。有本地安装包时执行 `npm install -g ./wuliuqi-cli-0.1.0.tgz`。发布至 npm 后可执行 `npm install -g @wuliuqi/cli`。

## 登录

默认连接 `https://wuliuqi-admin.vercel.app`。要指定其他后台，使用 `--server <HTTPS 根地址>`。本机开发允许使用 HTTP 回环地址。

```sh
wlq login
wlq whoami --json
wlq login --configure
wlq login --private
wlq logout
```

首次登录会打开浏览器。登录管理员账号后核对设备，勾选权限并确认，终端自动保存授权。等待时间为 5 分钟。相同后台、账号、设备名及有效本地会话可直接复用，复用不会延长 30 天有效期。保留 `wlq auth login`、`wlq auth status` 和 `wlq auth logout`。

- 默认勾选查看商品、查看店铺、创建与编辑、发布与上下架、上传和同步。成本价、绑定邮箱、改价、批量操作、删除默认关闭。`--private` 会预选成本价与绑定邮箱，仍需本人确认。
- `wlq login --configure` 可重新选择权限。后台「开放平台 → 授权设备」也可编辑权限或撤销设备。权限修改立即生效，待审批请求同步失效。改价、批量操作、删除仍需网页审批，批量操作还需要对应的单项权限。
- 无法自动打开浏览器时加 `--no-browser`，在同一台机器打开链接。远程终端使用 `wlq login --device`，在浏览器输入终端显示的设备码后选择权限。
- 凭证保存在用户主目录的 `.wuliuqi/session.json`，按用户文件权限保护，未加密。不要共享该文件。切换账号或环境会替换本地会话，切换前可用 `wlq logout` 撤销旧设备。

## 商品

```sh
wlq product list --status 1 --keyword CODM --page 1 --limit 20 --json
wlq product get 42 --json
wlq image upload ./cover.jpg --json
wlq product create --file product.json --json
wlq product edit 42 --version "$VERSION" --file patch.json --json
wlq product publish 42 --version "$VERSION" --json
wlq product unpublish 42 --version "$VERSION" --json
wlq product delete 42 --version "$VERSION" --json
```

每次写入前用最新详情中的 `version` 替换示例里的 `$VERSION`。ID 是后台商品编号字段 `id`。售价单位为元。状态 1 上架、2 下架、3 已售。列表每页最多 100 件，可用 `--sort latest`、`priceAsc` 或 `priceDesc`。图片支持 JPEG、PNG、GIF 和 WebP，单张最大 10 MiB。CLI 从后台申请单文件临时凭证，直接向腾讯云 COS 上传，输出的 URL 可加入商品图片数组。

新建默认下架，必须绑定后台已有且可用的邮箱。下例为 product.json，按需增加 `attributes` 和 `publishShopId`。店铺授权编号以字符串传入。

```json
{
  "title": "示例商品",
  "description": "商品详细描述",
  "images": ["https://example.com/cover.jpg"],
  "price": 120,
  "email": "sample@example.com",
  "status": 2
}
```

patch.json 仅包含需要改变的字段，例如 `{"price":128.5}`。所有文件均为 UTF-8 JSON，可用 `--file -` 从标准输入读取。批量文件含 1 至 20 个不同商品，每项使用自己的最新版本。

```json
{
  "changes": [
    {
      "id": 42,
      "version": "2026-01-02T03:04:05.000Z",
      "action": "edit",
      "patch": { "price": 128.5 }
    },
    { "id": 43, "version": "2026-01-02T03:04:05.000Z", "action": "delete" }
  ]
}
```

```sh
wlq product batch --file changes.json --json
wlq product batch --file changes.json --submit --json
wlq product approval "$APPROVAL_ID" --json
wlq sync status --json
wlq sync run --json
wlq sync run --full --json
```

默认批量预览只读取详情并标明版本是否过期。改价、删除和批量提交返回 `approval`，请本人在十分钟内打开 `approval.url` 核对。用申请设备按 `approval.id` 查询。只有 `applied` 表示后台已经执行。闲鱼结果另查后台发布记录。同步扫描可能产生双向写入。

## 输出与退出码

`--json` 在标准输出写一个 JSON 值，登录提示在标准错误。退出码 0 表示请求成功，可能仍待确认。1 表示连接或服务异常，2 表示参数错误，3 表示需要处理登录，4 表示版本或业务冲突。错误含 `error` 和 `message`。写入遇到超时先核对实际结果，再决定是否重新提交。
