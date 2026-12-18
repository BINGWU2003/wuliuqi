# 商品操作

示例 ID 与时间均需替换。系统以闲鱼商品为主体（1:1 对应闲管家商品 `productId`）。价格单位为元，保留至多两位小数。状态 1 为在售，2 为下架/草稿，3 为已售。

## 定位商品

```sh
wlq product list --tab pending_shop --shop 8001 --keyword CODM --page 1 --limit 20 --json
wlq product get 42 --json
```

每页最多 100 件，按 `pagination.totalPages` 翻页。支持 `--tab`（`all` | `listed` | `shop` | `pending_shop` | `offline` | `sold` | `ignored`）、`--shop`（店铺授权 ID）和 `--sort`（`latest` | `price_asc` | `price_desc`）。匹配多件时用编号、标题和价格让用户明确目标。

## 创建和修改

```sh
wlq image upload ./cover.jpg --json
wlq product create --file product.json --json
wlq product edit 42 --version "$VERSION" --file patch.json --json
wlq product publish 42 --version "$VERSION" --json
wlq product unpublish 42 --version "$VERSION" --json
wlq product delete 42 --version "$VERSION" --json
```

上传仅限用户指定的 JPEG、PNG、GIF、WebP，单张最大 10 MiB。按展示顺序把返回的 `url` 写入 `images`。新建必须指定有效的授权店铺 `shopId`（取自 `shop list` 的 `authorize_id`，且已在店铺管理保存发布模板），提供 1 至 9 个 HTTPS 图片地址、标题、5~5000 字节纯文本描述和正数售价。默认 `publishNow: false` 创建闲管家草稿，`showInShop: false` 不展示在前台网站；`email`、`costPrice`、`attributes` 均可选。

```json
{
  "shopId": "8001",
  "title": "示例商品",
  "description": "商品纯文本详细描述信息",
  "price": 128,
  "images": ["https://example.com/cover.jpg"],
  "publishNow": false,
  "showInShop": false,
  "costPrice": 80,
  "attributes": { "mythic_skins": 5 }
}
```

每次操作前取最新详情 `version` 替换 `$VERSION`。`patch.json` 只写变更字段：

- 仅修改本地扩展字段（`showInShop`、`ignored`、`attributes`、`costPrice`、`email`）直接落库，不调用闲鱼接口；首次开启 `showInShop: true` 时自动分配序列号 `serialNumber`。
- 修改闲鱼公开字段（`title`、`description`、`images`、`price`、`status`）会先校验远端版本并实时直调闲管家接口，受理后进入 `verifying` 异步确认状态。

可用 `--file -` 读取标准输入。已售商品不可修改闲鱼内容或重新上架。

## 批量与审批

批量文件包含 1 至 20 个不同商品，分别填入详情中的版本。仅支持 `edit` 与 `delete`。仅预览时使用第一条命令。用户明确要求提交时，核对 `preview` 中每项的 `before`、目标值和 `stale`，发现过期先重新核对。

```json
{
  "changes": [
    {
      "id": 42,
      "version": "2026-01-02T03:04:05.000Z",
      "action": "edit",
      "patch": { "showInShop": true }
    },
    {
      "id": 43,
      "version": "2026-01-03T04:05:06.000Z",
      "action": "edit",
      "patch": { "price": 150 }
    }
  ]
}
```

```sh
wlq product batch --file changes.json --json
wlq product batch --file changes.json --submit --json
wlq product approval "$APPROVAL_ID" --json
```

改价、删除、批量提交必须本人在网页确认。用 `approval.id` 替换 `$APPROVAL_ID`。`pending` 等待本人处理，`applied` 表示后台已执行，`rejected`、`expired`、`revoked` 表示未执行。不要自动重提。删除严格遵守闲管家限制：仅闲管家草稿/待发布商品支持同步删除；已上架或闲鱼 App 下架的商品请在闲鱼 App 删除，或通过 `{"ignored": true}` 隐藏。
