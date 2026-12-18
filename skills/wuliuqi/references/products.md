# 商品操作

示例 ID 与时间均需替换。价格单位为元，保留至多两位小数。状态 1 为上架，2 为下架，3 为已售。

## 定位商品

```sh
wlq product list --keyword CODM --status 1 --page 1 --limit 20 --json
wlq product get 42 --json
```

每页最多 100 件，按 pagination.totalPages 翻页。可选排序 latest、priceAsc 或 priceDesc。匹配多件时用内部编号、标题和价格让用户明确目标。

## 创建和修改

```sh
wlq image upload ./cover.jpg --json
wlq product create --file product.json --json
wlq product edit 42 --version "$VERSION" --file patch.json --json
wlq product publish 42 --version "$VERSION" --json
wlq product unpublish 42 --version "$VERSION" --json
wlq product delete 42 --version "$VERSION" --json
```

上传仅限用户指定的 JPEG、PNG、GIF、WebP，单张最大 10 MiB。按展示顺序把返回的 url 写入 images。新建需 1 至 9 个 HTTPS 图片地址、标题、纯文本描述、售价和后台已有的可用邮箱。缺少业务字段时先补全。默认保存为下架商品，只有明确要求发布才设 status 为 1。指定店铺时用 shop list 提供的有效 authorize_id 字符串数组。

```json
{
  "title": "示例商品",
  "description": "商品详细描述",
  "price": 128,
  "images": ["https://example.com/cover.jpg"],
  "email": "sample@example.com",
  "status": 2,
  "publishShopId": "8001"
}
```

每次操作前取最新详情 version 替换 $VERSION。patch.json 只写变更字段，例如 `{"title":"新标题"}` 或 `{"price":129.5}`。修改图片需传完整有序数组。可用 `--file -` 读取标准输入。已售商品不可重新上架。

## 批量与审批

批量文件包含 1 至 20 个不同商品，分别填入详情中的版本。仅支持 edit 与 delete。仅预览时使用第一条命令。用户明确要求提交时，核对 preview 中每项的 before、目标值和 stale，发现过期先重新核对。

```json
{
  "changes": [
    {
      "id": 42,
      "version": "2026-01-02T03:04:05.000Z",
      "action": "edit",
      "patch": { "status": 2 }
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

改价、删除、批量提交必须本人在网页确认。用 approval.id 替换 $APPROVAL_ID。pending 等待本人处理，applied 表示后台已执行，rejected、expired、revoked 表示未执行。不要自动重提。仅允许删除已下架且未售的账号，无法从后台恢复。变更执行后回查商品和发布记录。
