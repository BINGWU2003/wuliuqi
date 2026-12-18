-- One-time cutover only. Stop writers and restore-test the backup first.
-- Set wlq.reset_database and wlq.backup_verified in the same session.
-- Run before 20261218000900_single_shop. No CASCADE and no identity reset.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $guard$
BEGIN
 IF current_setting('wlq.reset_database',true) IS DISTINCT FROM current_database()
 OR current_setting('wlq.backup_verified',true) IS DISTINCT FROM 'yes'
 OR to_regclass('public.xianyu_sync_logs') IS NOT NULL THEN
   RAISE EXCEPTION 'Wrong target, missing backup confirmation, or cutover already complete';
 END IF;
END $guard$;
LOCK TABLE codm_accounts,codm_emails,xianyu_sync,xianyu_tasks,xianyu_publications,
 xianyu_product_mappings,xianyu_conflicts,xianyu_alerts,api_approvals,api_audits IN ACCESS EXCLUSIVE MODE;
DO $check$
BEGIN
 IF EXISTS(SELECT FROM xianyu_sync WHERE enabled OR until>now() AT TIME ZONE 'UTC' AND lease IS NOT NULL)
 OR EXISTS(SELECT FROM xianyu_publications WHERE state IN ('creating','running','unknown','pending')) THEN
   RAISE EXCEPTION 'Stop sync and resolve in-flight writes before reset';
 END IF;
END $check$;
DELETE FROM api_approvals;
DELETE FROM xianyu_tasks;
DELETE FROM xianyu_conflicts;
DELETE FROM xianyu_publications;
DELETE FROM xianyu_product_mappings;
DELETE FROM xianyu_alerts;
DELETE FROM api_audits WHERE product_id IS NOT NULL OR source='sync';
DELETE FROM codm_accounts;
UPDATE codm_emails SET bind_status=2 WHERE bind_status=1;
UPDATE sequence_counters SET current_value=0 WHERE counter_name='CODM_ACCOUNT';
UPDATE xianyu_sync SET cursor=0,"fullDay"='',lease=NULL,until=now() AT TIME ZONE 'UTC';
COMMIT;
