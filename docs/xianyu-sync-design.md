# 闲鱼为核心的双向同步与前台扩展架构设计

> 这份文档记录重构前的设计。后续开发和验收请从[闲管家商品镜像与本地经营管理](./xianyu-refactor-design.md)进入，尤其注意上架确认、成交记录和商城展示规则的变化。

全仓采用「闲鱼商品唯一主数据（Xianyu-First）+ 本地前台扩展字段」架构。部署、AI 配置与开放 API 细节见 [运维参考](./xianyu.md)。

## 核心定位

- **以闲鱼/闲管家商品为主体**：后台每条商品记录 1:1 对应一家授权店铺下的一个闲管家商品（`productId`），无“仅商城销售”、独立待审核池、回收站或人工三方冲突裁决。
- **聚焦商品管理闭环**：通过闲管家开放平台（`open.goofish.pro`）管理多店铺、新建草稿/发布、编辑标题/描述/图片、改价、上下架、删除草稿，以及售出/下架/售罄状态感知。暂不接订单、发货与客服消息。
- **字段职责分离**：
  - **闲鱼公开字段（闲鱼为真相源）**：标题、纯文本描述、图片列表及顺序、售价、闲鱼链接、远端销售状态、归属店铺、远端更新时间。
  - **前台与内部扩展字段（本地为真相源，永不被同步覆盖）**：前台展示开关（`showInShop`）、忽略标记（`ignored`）、序列号（`serialNumber`）、动态游戏属性（`attributes`）、成本价（`costPrice`）、实际成交价（`soldPrice`）、成交时间（`soldAt`）、绑定邮箱（`email`）。

## 数据模型

| 模型                            | 职责                                                                                                                                                                                                                                                                |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `XianyuProduct`                 | 唯一商品主表：自增 `id`（用于前台 `/accounts/codm/[id]`）、唯一 `productId`、可空唯一 `itemId`、所属 `shopId`、公开字段、`remoteStatus` / `publishStatus` / `remoteUpdateTime`、`syncState`（`synced` / `verifying` / `failed`）与 `syncExpected`，及本地扩展字段。 |
| `XianyuShop`                    | 授权店铺清单与有效状态。                                                                                                                                                                                                                                            |
| `XianyuPublishTemplate`         | 按店铺保存的建品发布模板（从同类商品提取类目、属性、运费、成色与发货地区）。                                                                                                                                                                                        |
| `XianyuSync` / `XianyuTask`     | 同步开关（含 `autoShowInShop`）、增量游标、全量对账日、分布式租约、Webhook 去重与分页扫描任务。                                                                                                                                                                     |
| `XianyuSyncLog` / `XianyuAlert` | 双向同步明细日志与站内异常告警（应用层直接维护，无隐式数据库触发器）。                                                                                                                                                                                              |
| 其他业务表                      | `CodmEmail`、`GameEmailPostfix`、`GameAttributeDefinition`、`Carousel`、`SequenceCounter`、`User`、`ApiDevice`、`ApiApproval`、`ApiAudit`、`XianyuQuota`。                                                                                                          |

## 双向同步与一致性规则

### 1. 后台 / Open API 写入路径

- **仅改本地扩展字段**（`showInShop`、`ignored`、`attributes`、`costPrice`、`soldPrice`、`email`）：直接更新 PostgreSQL，不调用闲管家接口。
- **改闲鱼公开字段或上下架/建品/删草稿**：
  1. 校验 `XIANYU_WRITE_ENABLED=true`。
  2. 提交前比对 `remoteUpdateTime` 乐观锁，远端已变动则拦截提示刷新。
  3. **实时直调闲管家 API**：接口拒单当场报错不写脏状态；受理成功（`code: 0`）后更新本地镜像，将 `syncState` 置为 `verifying` 并记录 `syncExpected`，入队异步回查任务，由 Webhook 或定时同步回查 `product/detail` 确认收敛。
  4. **新建商品**：选择目标授权店铺并套用该店发布模板（库存固定为 1），先创建拿到 `productId`，勾选立即上架后再调用发布接口。

### 2. 定期同步与实时感知

- **Webhook 推送**（`POST /api/xianyu/webhook`）：原文验签、300 秒时间窗、SHA-256 去重后快速应答并入队详情回查。
- **定时调度**（`POST /api/xianyu/cron`）：
  - 每 5 分钟按 `update_time` 增量扫描（重叠 60 秒窗口）。
  - 每日北京时间跨日后首次执行全量扫描，并将库内已知商品（含超过 6 个月未修改的在售/待确认商品）纳入逐条 `product/detail` 回查队列，绕开列表接口 6 个月窗口限制。
  - 定时回查所有 `syncState = verifying` 商品，确认生效置为 `synced`，超时未收敛标为 `failed` 并生成告警。
- **同步不覆盖本地扩展**：远端拉取仅更新公开字段与状态（除下方自动生命周期联动外）。

## 前台展示与生命周期联动

| 规则                 | 行为                                                                                                                                                                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **前台可见条件**     | `apps/shop` 仅展示 `showInShop = true && ignored = false && remoteStatus = 22 && soldAt IS NULL` 的商品。                                                                                              |
| **首次开启前台展示** | 同步入库默认 `showInShop = false`（若同步设置开启 `autoShowInShop`，在售未忽略商品会自动设为 `true`）；首次开启前台展示时自动分配 `serialNumber`（已分配则复用）；邮箱、成本价、属性建议补齐但不阻塞。 |
| **描述与图片**       | 描述统一为纯文本（前台 `whitespace-pre-wrap`）；闲鱼图片复用阿里图源 URL，后台新上传走腾讯云 COS 并推给闲鱼。                                                                                          |
| **闲鱼下架 / 售罄**  | 自动置 `showInShop = false`；售罄保留邮箱不计成交并生成待核实告警。                                                                                                                                    |
| **闲鱼售出下架**     | 标记已售、置 `showInShop = false`、自动释放绑定邮箱；未填 `soldPrice` 时在列表与告警提示补录成交价。                                                                                                   |
| **后台确认售出**     | 填写成交价与时间，立即置 `showInShop = false`、释放邮箱并直调闲管家下架；若远端仍未确认下架则持续保留告警。                                                                                            |
| **删除与忽略**       | 仅草稿箱/待发布商品支持同步删除远端并移除本地记录；已发布或闲鱼 App 下架的商品不支持 API 删除，需在闲鱼 App 删除或在后台标记 `ignored = true` 隐藏。                                                   |

## 后台模块与开放平台

- **后台导航**：业务统计（`/dashboard/overview`）、商品管理（`/dashboard/accounts`）、店铺管理（`/dashboard/xianyu/shops`）、同步日志（`/dashboard/xianyu/sync`）、邮箱列表与后缀（`/dashboard/emails`、`/dashboard/emails/postfixes`）、属性定义（`/dashboard/attribute-definitions`）、首页轮播（`/dashboard/carousels/home_ads`）、开放平台（`/dashboard/platform`）。
- **商品管理交互**：顶部状态 Tab（闲鱼在售 / 前台已展 / 待补商城资料 / 草稿与下架 / 已售 / 已忽略）+ 店铺筛选 + 快捷改价/上下架/前台展示切换 + 批量规则/AI 提取属性（`/api/accounts/batch-enrich`）；编辑弹窗拆分「闲鱼同步信息」与「前台与内部扩展」区块。
- **全仓统一契约**：`packages/db`、`packages/types`、`packages/validators`、`packages/domain`、`apps/admin`、`apps/shop`、`/api/v1`、`packages/api-client`、`packages/cli` 和 `skills/wuliuqi` 共用同一商品模型。
