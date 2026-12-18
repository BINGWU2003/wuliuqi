# 五六七 CLI

需要 Node.js 24 或更高版本。安装包提供等价命令 `wlq` 和 `wuliuqi`。有本地安装包时执行 `npm install -g ./wuliuqi-cli-0.1.0.tgz`。发布至 npm 后可执行 `npm install -g @wuliuqi/cli`。

## 登录

将示例域名换成自己的管理后台 HTTPS 根地址。本机开发允许使用 HTTP 回环地址。

```sh
wlq auth login --server https://admin.example.com --name workstation
wlq auth status --json
wlq shop list --json
```

默认打开本机浏览器。加 `--no-browser` 可手动在同一台机器打开登录地址。远程终端使用 `--device`，在个人浏览器核对设备并输入终端显示的设备码。仅在需要时勾选读取成本和邮箱。访问和刷新令牌保存在用户主目录的 `.wuliuqi/session.json`，按用户文件权限保护，未加密。不要共享该文件。再次登录会替换本机配置，切换前建议先用 `wlq auth logout` 撤销旧设备。也可在后台「开放平台」撤销设备。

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

新建默认下架，必须绑定后台已有且可用的邮箱。下例为 product.json，按需增加 `attributes` 和 `publishShopIds`。店铺授权编号以字符串传入。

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
