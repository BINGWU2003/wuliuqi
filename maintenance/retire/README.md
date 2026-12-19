# 旧业务下线与恢复（历史归档）

2026-12-17 已在 `apps/admin/.env` 指向的 Supabase 主库完成三国杀业务与旧知识库表的下线归档与复核。

## 执行结果

- 在事务内将 9 张专用表连同索引、约束和序列迁入受限模式 `retirement_backup_20261217`（不对客户端开放），共享表仅移出对应属性定义与序列计数器；未清理对象存储或第三方服务。
- 归档对象：三国杀（10 账号、11 邮箱、5 属性、1 计数器）与知识库（1 库、5 分类、3 文章、5 FAQ、7 向量块、76 会话、104 消息）。
- 清理前后按主键比对行数与摘要，保留数据（CODM 业务、邮箱、属性、计数器、用户、轮播、邮箱后缀）完全一致。

## 脚本用法

从仓库根目录执行（默认读取 `apps/admin/.env`）：

- `node maintenance/retire/run.mjs verify`：复查旧表已移出、共享记录已清理及备份数量。
- `node maintenance/retire/run.mjs preview`：在保存点内演练归档与恢复后回滚。
- `node maintenance/retire/run.mjs apply`：已执行环境**切勿重复运行**。全新环境重放 `20261217000100_retire_unused_game` 迁移即可清理空表；若存在存量数据，迁移会中止，须先单独备份清理。

## 恢复步骤

暂停写入并确认 `public` 无同名表或冲突记录后，在同一连接内 `BEGIN` → 执行 `restore.sql` → 执行 `precheck.sql`，将结果与 `backup.sql` 对照无误后 `COMMIT`（否则 `ROLLBACK`），再切回兼容版本。备份模式位于同实例，不可替代异地备份。
