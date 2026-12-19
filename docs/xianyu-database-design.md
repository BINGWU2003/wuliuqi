# 商品镜像数据库设计

[总设计](./xianyu-refactor-design.md) · [字段字典](./xianyu-field-mapping.md) · [迁移顺序](./xianyu-migration-plan.md)

本文是 PostgreSQL / Prisma 的目标模型，现状以 [schema.prisma](../packages/db/prisma/schema.prisma) 为准。逻辑列名指最终数据库列。上线过渡期通过并行表或新列承载，禁止对旧表直接按新单位读写。

## 标识与关系

- `xianyu_products.id` 是现有本地 bigint 主键。管理后台、商城链接及审计引用的本地 ID 保持不变。`product_id` 是闲管家商品 ID，唯一。子表统一用 `local_id` 引用本地主键，防止两个 ID 混用。
- 一件商品对应一条扩展、多条刊登、多笔历史成交、最多一笔有效成交，以及多条邮箱事件、快照和操作。店铺与商品经刊登关联。一个店铺有多份模板，最多一份默认模板。
- 远端 ID、店铺授权 ID、刊登 ID 用字符串存储，保留所有有效数字。无刊登 ID 时用 NULL。业务类型、状态、数量用整数，远端状态不约束成封闭枚举。未知枚举要能落库并阻止危险操作。
- 价格、原价、运费、成本、实际成交价使用 bigint 整数分，金额运算用精确整数或十进制。人民币元输入限制两位小数。远端秒值用 bigint，定时字符串按来源保留。本地事件时间用 timestamptz 记录绝对时刻，页面及自然日统计使用 Asia/Shanghai。
- 默认限制删除有历史关联的父记录，禁用商品到成交、邮箱、审计、快照的级联删除。`-1` 保留同一行。整体设计不包含订单表。

## 一、远端数据

以下表中的业务字段逐项定义见[接口映射](./xianyu-field-mapping.md)。缺失的可选值允许 NULL，不能擅自填入 0、空串或默认销售状态。

| 表                        | 字段组                                                                                                                                   | 约束和使用                                                                                    |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `xianyu_products`         | `id`、`product_id`、`product_status`、`publish_status`、`title`                                                                          | 主键、远端唯一键。新建仅获受理时放入操作记录，查到可靠详情才作为已确认镜像                    |
| 同表                      | `item_biz_type`、`sp_biz_type`、`channel_cat_id`、`channel_pv`、`stuff_status`、`outer_id`、`detail_images`                              | 属性和详情图为有序 JSONB，禁止写入游戏自定义属性                                              |
| 同表                      | `price`、`original_price`、`express_fee`、`stock`、`sold`                                                                                | 约束非负，接受 0 库存。写请求另按接口校验                                                     |
| 同表                      | `source`、`spec_type`、`district_id`、`list_update_time`、`list_observed_at`                                                             | 列表补充信息及其独立版本，`source` 不能用同步任务来源填充                                     |
| 同表                      | `create_time`、`update_time`、`online_time`、`offline_time`、`sold_time`、`specify_publish_time`                                         | 详情修改时间用于比对新旧版本。无有效版本时阻止覆盖及写操作                                    |
| 同表                      | `revision`、`current_snapshot_id`、`last_synced_at`、`created_at`、`updated_at`                                                          | 本地修订号、最近有效快照、核对时间及行时间。无业务变化的心跳不增加业务修订号                  |
| `xianyu_product_listings` | `id`、`local_id`、`authorize_id`、`user_name`、`item_id`、`status`、`position`、`snapshot_id`                                            | 每条发布行独立保存。可暂未匹配店铺。位置只在该快照内有意义                                    |
| 同表                      | `province`、`city`、`district`、`title`、`content`、`images`、`white_images`、`service_support`、`express_way`、`is_self_pickup`         | `images` 为有序数组，`white_images` 为单字符串。链接基于当前有效 `item_id` 生成，旧值留在快照 |
| `xianyu_shops`            | `authorize_id`、`user_identity`、`user_name`、`user_nick`、`shop_name`、`authorize_expires`                                              | 授权 ID 主键，原 `id` 值不变。会员标识建索引，不以可变店名关联                                |
| 同表                      | `is_valid`、`valid_end_time`、`is_trial`、`is_deposit_enough`、`is_pro`、`service_support`、`item_biz_types`、`raw_data`、`last_seen_at` | 分开记录订购、授权、资质和最近出现时间。业务快照保留未建列字段                                |

刊登表保存当前集合。成功解析完整数组后，在锁定商品的事务内替换该商品的行并更新快照指针，唯一键为 `(local_id, position)`。按 `authorize_id, status, local_id` 和非空 `item_id` 检索。不要用 `item_id` 唯一约束丢弃平台返回的异常重复行。普通查询按商品去重。归属匹配不唯一时保存所有记录，挂起写操作并告警。缺失数组不能触发全删。

商品索引建议为 `(product_status, update_time DESC, id)`、`(publish_status, id)`。列表通过关联表按店铺做存在性查询，避免多刊登造成翻页重复。

## 二、本地扩展和经营历史

### product_extensions

| 字段                                       | 约束及含义                                                                           |
| ------------------------------------------ | ------------------------------------------------------------------------------------ |
| `local_id`                                 | 主键兼商品外键，与商品同事务建空扩展。迁移保留现有值                                 |
| `serial_number`、`show_in_shop`、`ignored` | 编号非空时唯一。首次实际展示时原子发号，已有编号永久复用。展示意愿与忽略独立         |
| `attributes`、`remark`、`cost_price`       | JSONB 游戏属性、本地备注、可空成本分。成本未知与确认的 0 元分开                      |
| `email`                                    | 沿用本地绑定值和游戏邮箱规则，按邮箱查询建索引。更新绑定、邮箱池状态和历史必须同事务 |
| `revision`、`created_at`、`updated_at`     | 用于本地并发控制，变更只影响业务版本，不改变远端时间                                 |

新商品默认隐藏。现有自动展示设置仅可在新商品初始化时确定意愿，不能覆盖用户后续选择或重置迁移值。旧开关若曾被自动清空，无法从当前值证明原意，保留现值。

### product_sales

每次确认新增一行。字段包括 `id`、`local_id`、`sale_source`（闲鱼、微信、其他、历史来源未知）、`confirmation_method`（人工、远端事件、迁移）、`sold_price`、`sold_at`、`confirmed_at`、`confirmed_by`、`remark`、`event_key`、`revoked_at`、`revoked_by`、`revoke_reason` 和 `revision`。系统事件用任务标识追溯。实际金额和时间可缺，既有数据无法证明确认时间时保留空值并记录证据来源。新确认必须有确认时间。

- 有效成交以 `revoked_at IS NULL` 判断，数据库部分唯一索引覆盖 `local_id`。撤销必须填写原因和操作者，保留原记录。补录金额或时间更新同一笔并将前后值写入审计。
- `event_key` 唯一且撤销后继续占用。人工提交使用操作请求 ID，自动确认使用本地 ID 与销售轮次，见[防重规则](./xianyu-sync-rules.md)。同一事件不能因金额补录或快照变化而重建。
- 按 `sold_at` 为有效成交建部分索引。建议确认时保存 `cost_price_at_sale` 成本快照，避免后续调整成本改变已结算利润。缺失时允许有审计的补录，旧成本没有可验证依据时标记待核实。

### product_email_history

追加记录 `id`、`local_id`、邮箱池记录 ID（可空）、受限可见的原邮箱和新邮箱、`action`、`reason`、`actor`、`sale_id`、`operation_id`、`created_at`。记录绑定、换绑、人工解绑和成交释放，按 `(local_id, created_at DESC)` 检索。同一操作同一商品只入账一次。迁移只记录已知的当前关联，不能伪造历史事件。邮箱池 `codm_emails` 继续使用现有绑定规则。

## 三、快照、模板与任务

| 表                                                | 设计                                                                                                                                                                        |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `xianyu_product_snapshots`                        | `id`、`local_id`、`source`、`update_time`、`observed_at`、`task_id`、`payload_text`、`content_hash`。按商品和采集时间索引。存完整详情 data 的无损 JSON 文本，不保存请求凭证 |
| `xianyu_publish_templates`                        | 将店铺单主键扩展为独立 `id`，含 `authorize_id`、`name`、`is_default`、可空 `source_product_id`、`profile`、版本、时间。按店铺建默认模板部分唯一索引                         |
| 类目与属性缓存                                    | 以查询条件组合键区分类型、行业、类目和下级属性，记录响应、获取及过期时间。可重建，不是用户选择的存储位置                                                                    |
| `xianyu_product_sync_state`                       | `local_id` 主键，保存 `sync_state`、`sync_message`、`listing_cycle`、`handled_sold_cycle`、`baseline_complete`、最近确认状态和保护原因。同步标记不表达是否成交              |
| `xianyu_operations`                               | 唯一 `request_id`、可空 `local_id` 和远端 ID、目标店铺、动作、版本、变更字段、期望值、定时时间、受理及确认时间、结果、错误、操作者。先保存建品意图，获取 ID 后回填          |
| `xianyu_sync`、`xianyu_tasks`、`xianyu_quota`     | 沿用开关、游标、租约、任务和配额。任务补充模式、关联操作、窗口和重试信息，事件键去重                                                                                        |
| `xianyu_sync_logs`、`xianyu_alerts`、`api_audits` | 保留现有历史。日志关联任务、操作、商品、店铺。告警增加解决时间及处理结论。操作审计保存受权限保护的前后差异                                                                  |
| 迁移核实清单                                      | 保存运行批次、原行键、疑点、旧值、证据、处理决定和处理人。按批次、商品、疑点去重。与有效成交分开                                                                            |

快照只与同来源的最新一版比较。规范化对象键序，保留数组顺序、数值精度、字段缺失和 null 的区别。连续相同仅刷新本地核对时间。A→B→A 保存三次。最新有效快照长期保留，其他变化版本默认保留 90 天。清理不能删除仍被引用的版本。成交、撤销及关键操作审计独立长期留存。异常响应隔离保存，不能替换正常快照。快照和邮箱明文不得写入通用日志或开放 API。

## 四、并发与约束验收

1. 远端请求在数据库事务外执行。提交时按本地 ID 加锁，重读当前修订、销售轮次和有效成交，再做条件更新。首次创建通过远端唯一键重取冲突行。统一按商品、扩展、成交、邮箱顺序加锁，批量按 ID 排序。
2. 商品和刊登快照同事务。确认成交、释放邮箱、邮箱池重算、告警和审计同事务。向平台下架作为已持久化的后续操作独立执行。网络失败不得回滚已确认成交。
3. 本地扩展版本与远端版本独立。开放 API 的聚合版本要覆盖商品、刊登、扩展和成交变化，单纯刷新时间不使客户端失效。敏感授权或审批变化另外复验。
4. 约束以实际 PostgreSQL 迁移和并发测试验证。Prisma 模型难以表达的部分唯一索引由迁移 SQL 建立。核验两个并发确认只能生成一笔有效成交、重复通知只产生一次释放、同店并发设置默认模板最多成功一份。
