# 闲鱼同步

```sh
wlq shop list --json
wlq sync status --json
```

核对店铺 `user_name`、`authorize_id` 和 `is_valid`。检查 `enabled`（定时同步总开关）、`writeEnabled`（写入保护开关）、`queued`、`verifyingCount`（异步确认中商品数）、最近增量游标 `cursor`、全量日期 `fullDay` 和 `errors`。异常中的 `productId` 指闲管家商品编号，不能直接用作本地主键 `id`。

只有用户要求执行同步时才运行以下命令。默认增量，明确需要全量核对（含超过 6 个月未修改的在库商品回查）才加 `--full`。

```sh
wlq sync run --json
wlq sync run --full --json
```

`processed` 是本轮处理任务数。闲鱼同步下来的商品会直接进入「商品管理」，默认 `showInShop: false`（若同步设置开启了自动展示前台，在售商品会自动上架商城），在后台或通过 `product edit` 补充游戏属性并开启 `showInShop: true` 后即在前台网站展示。公开字段以闲鱼端最新数据为准，同步绝不覆盖本地扩展字段。
