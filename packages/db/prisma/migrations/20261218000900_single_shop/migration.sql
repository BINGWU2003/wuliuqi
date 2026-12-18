BEGIN;
DO $$ BEGIN
IF EXISTS (SELECT 1 FROM codm_accounts WHERE cardinality(publish_shop_ids)>1) THEN
 RAISE EXCEPTION 'Multiple shops found. Complete the documented backup and reset before cutover.';
END IF;
END $$;
ALTER TABLE codm_accounts ADD COLUMN publish_shop_id TEXT;
UPDATE codm_accounts SET publish_shop_id=publish_shop_ids[1];
ALTER TABLE codm_accounts DROP COLUMN publish_shop_ids;
ALTER TABLE xianyu_product_mappings ADD COLUMN review_draft JSONB;
DROP INDEX IF EXISTS xianyu_product_mappings_account_id_shop_id_key;
CREATE UNIQUE INDEX xianyu_product_mappings_account_id_key ON xianyu_product_mappings(account_id);
CREATE UNIQUE INDEX xianyu_product_mappings_product_id_key ON xianyu_product_mappings(product_id);
ALTER TABLE xianyu_sync ALTER COLUMN retries SET DEFAULT 3;
UPDATE xianyu_sync SET retries=LEAST(retries,3);
CREATE TABLE xianyu_sync_logs (
 id TEXT PRIMARY KEY, created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 direction TEXT NOT NULL, source TEXT NOT NULL, action TEXT NOT NULL, result TEXT NOT NULL,
 message TEXT, account_id TEXT, serial_number TEXT, product_id TEXT, shop_id TEXT, task_id TEXT,
 attempt INTEGER NOT NULL DEFAULT 0, changes JSONB
);
CREATE INDEX xianyu_sync_logs_created_at_idx ON xianyu_sync_logs(created_at);
CREATE INDEX xianyu_sync_logs_account_id_created_at_idx ON xianyu_sync_logs(account_id,created_at);
ALTER TABLE xianyu_sync_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE xianyu_publish_templates ENABLE ROW LEVEL SECURITY;

-- Append attempts independently of mutable task state. Only public fields enter changes.
CREATE FUNCTION wlq_sync_attempt() RETURNS trigger LANGUAGE plpgsql SET search_path=public,pg_temp AS $sync$
DECLARE
 aid bigint;
 pid text := NEW.product_id;
 sid text;
 sn text;
 src text;
 op text;
 outcome text;
 msg text;
 task text;
 n integer := 0;
 delta jsonb;
 previous jsonb;
 next_value jsonb;
 direction_value text;
BEGIN
 IF TG_TABLE_NAME='xianyu_tasks' THEN
   IF NEW.state NOT IN ('done','failed') AND NEW.attempts<=OLD.attempts THEN RETURN NULL; END IF;
   src:=NEW.source; task:=NEW.id; n:=OLD.attempts; msg:=NEW.message;
   IF src='publication' THEN aid:=split_part(task,'/',2)::bigint; END IF;
   direction_value:=CASE WHEN src='publication' THEN 'out' WHEN pid IS NULL THEN 'system' ELSE 'in' END;
   op:=CASE WHEN pid IS NULL AND aid IS NULL THEN '扫描' ELSE '同步核对' END;
   outcome:=CASE WHEN NEW.state='done' AND coalesce(msg,'') NOT LIKE '%冲突%' THEN 'done' ELSE 'failed' END;
   SELECT account_id,shop_id INTO aid,sid FROM xianyu_product_mappings WHERE product_id=pid LIMIT 1;
   IF src='publication' THEN aid:=split_part(task,'/',2)::bigint; END IF;
 ELSIF TG_TABLE_NAME='xianyu_publications' THEN
   IF NEW.target=3 AND NEW.state NOT IN ('cancelled','confirmed') THEN
     INSERT INTO xianyu_alerts(key,product_id,account_id,message)
     VALUES('urgent/'||NEW.account_id,NEW.product_id,NEW.account_id,'已售账号尚未确认闲鱼下架，请立即核对')
     ON CONFLICT(key) DO UPDATE SET acknowledged_by=NULL,updated_at=now();
   ELSE DELETE FROM xianyu_alerts WHERE key='urgent/'||NEW.account_id; END IF;
   IF NEW.state NOT IN ('confirmed','failed','pending','unknown','conflict') OR
     (TG_OP='UPDATE' AND OLD.state=NEW.state AND OLD.version=NEW.version) THEN RETURN NULL; END IF;
   aid:=NEW.account_id; direction_value:='out'; src:='publication'; msg:=NEW.message;
   task:='pub/'||aid||'/'||NEW.operation_id;
   SELECT coalesce(max(attempts),0) INTO n FROM xianyu_tasks WHERE id=task;
   op:=CASE WHEN NEW.target=3 THEN '售出下架' WHEN NEW.target=2 THEN '下架或编辑' ELSE '上架或编辑' END;
   outcome:=CASE WHEN NEW.state='confirmed' THEN 'done' ELSE NEW.state END;
   SELECT snapshot INTO previous FROM xianyu_product_mappings WHERE account_id=aid;
   SELECT jsonb_build_object('title',title,'priceCents',round(price*100),'images',images,'status',NEW.target) INTO next_value FROM codm_accounts WHERE id=aid;
   delta:=jsonb_build_object('baseline',previous,'target',next_value);
 ELSE
   IF TG_OP='UPDATE' AND NEW.remote=OLD.remote AND NEW.state=OLD.state AND NEW.account_id IS NOT DISTINCT FROM OLD.account_id THEN RETURN NULL; END IF;
   aid:=NEW.account_id;sid:=NEW.shop_id;src:='mapping';
   direction_value:=CASE WHEN EXISTS(SELECT 1 FROM xianyu_publications WHERE account_id=aid AND state IN ('creating','running')) THEN 'out' ELSE 'in' END;
   op:=CASE NEW.state WHEN 'pending' THEN '待审核' WHEN 'ignored' THEN '忽略或解绑' WHEN 'sold_out' THEN '售罄待核实' WHEN 'conflict' THEN '内容冲突' ELSE '商品变更' END;
   outcome:=CASE WHEN NEW.state='conflict' THEN 'conflict' ELSE 'done' END;
   delta:=jsonb_build_object('before',OLD.remote,'after',NEW.remote);
 END IF;
 SELECT serial_number,coalesce(sid,publish_shop_id) INTO sn,sid FROM codm_accounts WHERE id=aid;
 IF sid IS NULL THEN SELECT shop_id INTO sid FROM xianyu_product_mappings WHERE product_id=pid; END IF;
 INSERT INTO xianyu_sync_logs(id,direction,source,action,result,message,account_id,serial_number,product_id,shop_id,task_id,attempt,changes)
 VALUES(gen_random_uuid()::text,direction_value,src,op,outcome,msg,aid::text,sn,pid,sid,task,n,delta);
 RETURN NULL;
END $sync$;
CREATE TRIGGER wlq_log_task AFTER UPDATE ON xianyu_tasks FOR EACH ROW EXECUTE FUNCTION wlq_sync_attempt();
CREATE TRIGGER wlq_log_pub AFTER INSERT OR UPDATE ON xianyu_publications FOR EACH ROW EXECUTE FUNCTION wlq_sync_attempt();
CREATE TRIGGER wlq_log_mapping AFTER INSERT OR UPDATE ON xianyu_product_mappings FOR EACH ROW EXECUTE FUNCTION wlq_sync_attempt();
COMMIT;
