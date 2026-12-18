# 闲鱼同步

```sh
wlq shop list --json
wlq sync status --json
```

核对店铺 user_name、authorize_id 和 is_valid。检查 enabled、queued、最近增量游标 cursor、全量日期 fullDay 和 errors。异常中的 productId 指管家商品，不能直接用作后台商品 id。

只有用户要求执行同步时才运行以下命令。默认增量，明确需要全量核对才加 --full。扫描可触发后台和闲鱼的双向写入。

```sh
wlq sync run --json
wlq sync run --full --json
```

processed 是本轮处理任务数，不代表成功上架件数。回查同步状态，具体发布结果看「闲鱼管理 → 发布记录」。新导入的商品进入待完善流程。发现冲突时由用户在「同步中心」逐项裁决。不要通过重新创建、强制上架或覆盖字段解决未知结果。
