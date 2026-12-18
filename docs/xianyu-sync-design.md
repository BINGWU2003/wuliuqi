# 闲鱼为核心的双向同步与前台扩展架构设计

2026-12-18 · 全仓重构为「闲鱼商品唯一主数据（Xianyu-First）+ 本地前台扩展字段」架构。

## 核心定位

- **100% 以闲鱼/闲管家商品为主体**：Admin 中每一条商品记录都直接 1:1 对应一家授权店铺下的一个闲管家商品（`productId`），彻底取消“仅商城销售”、独立“待审核商品”池、回收站和人工三方冲突裁决。
- **聚焦商品管理闭环**：通过闲管家开放平台（`open.goofish.pro`）实现多店铺管理、新建草稿/发布、编辑标题/描述/图片、改价、上下架、删除草稿，以及售出/下架/售罄状态感知。暂不接订单、发货与客服消息。
- **公开字段与扩展字段职责分离**：
  - **闲鱼公开字段（闲鱼为真相源）**：标题、纯文本描述、图片列表及顺序、售价、闲鱼链接、远端销售状态、归属店铺、远端更新时间。
  - **前台与内部扩展字段（本地为真相源，永不被闲鱼同步覆盖）**：前台展示开关（`showInShop`）、忽略标记（`ignored`）、序列号（`serialNumber`）、动态游戏属性（`attributes`）、成本价（`costPrice`）、实际成交价（`soldPrice`）、成交时间（`soldAt`）、绑定邮箱（`email`）。

## 数据模型

废除旧的 `codm_accounts`、`xianyu_product_mappings`、`xianyu_publications`、`xianyu_conflicts` 及相关复杂数据库触发器，新建统一的 `xianyu_products` 主表：

| 模型                            | 职责                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `XianyuProduct`                 | 唯一商品主表：保存自增 `id`（兼容前台 `/accounts/codm/[id]` 路由）、唯一 `productId`、唯一可空 `itemId`、所属 `shopId`、闲鱼公开字段、`remoteStatus` / `publishStatus` / `remoteUpdateTime`、`syncState`（`synced` / `verifying` / `failed`）与 `syncExpected`，以及本地扩展字段（`showInShop`、`ignored`、`serialNumber`、`attributes`、`costPrice`、`soldPrice`、`soldAt`、`email`）。 |
| `XianyuShop`                    | 授权店铺清单与有效状态。                                                                                                                                                                                                                                                                                                                                                                 |
| `XianyuPublishTemplate`         | 按店铺保存的建品发布模板（从同类商品一键提取类目、属性、运费、成色和发货地区）。                                                                                                                                                                                                                                                                                                         |
| `XianyuSync` / `XianyuTask`     | 定时同步配置、增量游标、全量对账日、分布式租约、Webhook 去重与分页扫描任务。                                                                                                                                                                                                                                                                                                             |
| `XianyuSyncLog` / `XianyuAlert` | 双向同步明细日志与站内异常告警（应用层直接维护，无隐式触发器）。                                                                                                                                                                                                                                                                                                                         |
| 保留业务表                      | `CodmEmail`、`GameEmailPostfix`、`GameAttributeDefinition`、`Carousel`、`SequenceCounter`、`User`、`ApiDevice`、`ApiApproval`、`ApiAudit`、`XianyuQuota`。                                                                                                                                                                                                                               |

## 双向同步与一致性规则

### 1. Admin / Open API 写入路径

- **仅修改本地扩展字段**（`showInShop`、`ignored`、`attributes`、`costPrice`、`soldPrice`、`email`）：直接更新 PostgreSQL，不调用闲管家接口。
- **修改闲鱼公开字段或上下架/建品/删草稿**：
  1. 校验 `XIANYU_WRITE_ENABLED=true`。
  2. 提交前实时回查或比对 `remoteUpdateTime` 乐观锁；若闲鱼 App 刚改动过则拦截并提示刷新，避免盲目覆盖。
  3. **实时直调闲管家 API**：接口拒单（参数错误、授权失效、已售出等）当场返回错误，不写入脏状态；接口受理成功（`code: 0`）后更新本地镜像，将 `syncState` 置为 `verifying` 并记录 `syncExpected`，同时入队异步回查任务，由 Webhook 或下次定时同步回查 `product/detail` 确认最终一致。
  4. **新建商品**：选择目标授权店铺并套用该店发布模板（库存固定为 1），先创建闲管家商品拿到 `productId`，若选择立即上架再调用发布接口。

### 2. 定期同步与实时感知

- **Webhook 推送**（`POST /api/xianyu/webhook`）：原文验签、时间窗 300 秒、SHA-256 去重后快速应答并入队详情回查。
- **定时调度**（`POST /api/xianyu/cron`，携带 `CRON_SECRET`）：
  - 每 5 分钟按 `update_time` 增量扫描（重叠 60 秒窗口）。
  - 每日北京时间跨日后首次执行全量扫描，并把库内已知商品（包含超过 6 个月未修改的在售/待确认商品）一并加入逐条 `product/detail` 回查队列，绕开列表接口 6 个月时间窗限制。
  - 定时回查所有 `syncState = verifying` 的商品，确认远端生效后置为 `synced`；超过确认窗口仍未收敛则标为 `failed` 并生成告警。
- **同步覆盖原则**：远端拉取只更新闲鱼公开字段和状态，**绝不覆盖** `showInShop`、`ignored`、`serialNumber`、`attributes`、`costPrice`、`soldPrice`、`soldAt`、`email` 等本地扩展字段（除下述自动生命周期联动外）。

## 前台展示与生命周期联动

| 规则                 | 行为                                                                                                                                                                                              |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **前台可见条件**     | `apps/shop` 仅展示 `showInShop = true && ignored = false && remoteStatus = 22 && soldAt IS NULL` 的商品。                                                                                         |
| **首次开启前台展示** | 同步入库默认 `showInShop = false` 且扩展字段全可空；首次开启 `showInShop = true` 时自动分配 `serialNumber`（已分配则复用）；邮箱、成本价、游戏属性建议补齐但不强制卡死。                          |
| **描述与图片**       | 描述全仓统一为纯文本（前台 `whitespace-pre-wrap` 展示）；闲鱼同步下来的图片直接复用阿里图源 URL，Admin 新上传/换图走腾讯云 COS 并推给闲鱼；前台水印下载兼容跨域代理。                             |
| **闲鱼下架 / 售罄**  | 自动置 `showInShop = false`；售罄保留邮箱不计成交，并生成待核实告警。                                                                                                                             |
| **闲鱼售出下架**     | 标记已售、自动置 `showInShop = false`、自动释放绑定邮箱；若未填写 `soldPrice` 则在列表和告警栏提示「待补实际成交价」，补齐后计入业务统计利润。                                                    |
| **后台确认售出**     | 填写实际成交价与时间，立即置 `showInShop = false`、释放邮箱，并直调闲管家下架；若闲鱼端仍未确认下架则持续保留最高优先级告警。                                                                     |
| **删除与忽略**       | 严格遵守闲管家接口能力：草稿箱/待发布商品支持同步删除远端并移除本地记录；已发布或闲鱼 App 下架的商品不支持 API 删除（提示在闲鱼 App 手动删除），支持在 Admin 标记 `ignored = true` 隐藏无关商品。 |

## Admin 页面与开放平台

- **导航精简**：业务统计、商品管理（合并原“全部账号”与“待审核商品”）、店铺管理、同步日志、邮箱管理（列表/后缀）、属性定义、首页轮播、开放平台。
- **商品管理主视图**：顶部状态 Tab（闲鱼在售 / 前台已展 / 待补商城资料 / 草稿与下架 / 已售 / 已忽略）+ 店铺筛选 + 行内快捷改价、上下架、一键切换前台展示；编辑弹窗明确拆分「闲鱼同步信息」与「前台与内部扩展（集成规则 + AI 一键提取游戏属性）」双区块。
- **全仓统一契约**：`packages/db`、`packages/types`、`packages/validators`、`packages/domain`、`apps/admin`、`apps/shop`、`/api/v1`、`packages/api-client`、`packages/cli` 和 `skills/wuliuqi` 同步升级至新模型。

## 切换与一次性重置

新迁移直接建立 `xianyu_products` 并移除旧的四张商品/映射/发布/冲突表及旧触发器，同时重置邮箱绑定状态与编号计数器，保留 `codm_emails`、`game_email_postfixes`、`game_attribute_definitions`、`carousels`、`users`、`xianyu_shops`、`xianyu_publish_templates`。部署后先关闭写入开关执行一次全量只读同步，核对商品和店铺模板正常后再开启 `XIANYU_WRITE_ENABLED=true` 与自动同步。
