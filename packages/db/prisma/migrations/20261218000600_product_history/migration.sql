-- AlterTable
ALTER TABLE "api_audits" ADD COLUMN     "source" TEXT NOT NULL DEFAULT 'api';

-- CreateTable
CREATE TABLE "xianyu_alerts" (
    "key" TEXT NOT NULL,
    "product_id" TEXT,
    "account_id" BIGINT,
    "message" TEXT NOT NULL,
    "acknowledged_by" INTEGER,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "xianyu_alerts_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "xianyu_alerts_acknowledged_by_updated_at_idx" ON "xianyu_alerts"("acknowledged_by", "updated_at");

-- CreateIndex
CREATE INDEX "api_audits_product_id_created_at_idx" ON "api_audits"("product_id", "created_at");

ALTER TABLE xianyu_alerts ENABLE ROW LEVEL SECURITY;

-- Keep one active notification per source. An unchanged alert stays acknowledged.
CREATE FUNCTION wlq_record_channel_event() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  k text;
  pid text;
  aid bigint;
  problem text;
  log_action text;
  log_result text;
  meta jsonb;
BEGIN
  IF TG_TABLE_NAME='xianyu_publications' THEN
    aid := OLD.account_id;
    IF TG_OP <> 'DELETE' THEN
      aid := NEW.account_id;
      pid := NEW.product_id;
      IF NEW.state IN ('failed','unknown','conflict') THEN
        problem := COALESCE(NEW.message, '闲鱼发布异常');
      END IF;
      IF NEW.state IN ('confirmed','failed','unknown','conflict','pending','cancelled')
         AND (TG_OP='INSERT' OR OLD.state IS DISTINCT FROM NEW.state OR OLD.message IS DISTINCT FROM NEW.message) THEN
        log_action := '闲鱼发布';
        log_result := NEW.state;
        meta := jsonb_build_object('productId',pid,'version',NEW.version,'target',NEW.target,'message',NEW.message);
      END IF;
    END IF;
    k := 'publication/'||aid;
  ELSIF TG_TABLE_NAME='xianyu_tasks' THEN
    k := 'task/'||NEW.id;
    pid := NEW.product_id;
    IF NEW.state='failed' THEN problem := COALESCE(NEW.message,'任务重试耗尽'); END IF;
    IF pid IS NOT NULL AND NEW.state IN ('done','failed') THEN
      SELECT min(account_id) INTO aid FROM xianyu_product_mappings WHERE product_id=pid;
      IF aid IS NOT NULL THEN
        log_action := '同步核对';
        log_result := NEW.state;
        meta := jsonb_build_object('productId',pid,'source',NEW.source,'message',NEW.message,'attempts',NEW.attempts);
      END IF;
    END IF;
  ELSE
    pid := NEW.product_id;
    aid := NEW.account_id;
    k := 'mapping/'||pid||'/'||NEW.shop_id;
    IF NEW.state='conflict' THEN problem := '关联或内容冲突，请核对店铺商品 '||NEW.item_id; END IF;
  END IF;
  IF problem IS NULL THEN
    DELETE FROM xianyu_alerts WHERE key=k;
  ELSE
    INSERT INTO xianyu_alerts AS a(key,product_id,account_id,message,updated_at)
    VALUES(k,pid,aid,problem,date_trunc('milliseconds',clock_timestamp()))
    ON CONFLICT(key) DO UPDATE SET message=excluded.message,product_id=excluded.product_id,
      account_id=excluded.account_id,updated_at=excluded.updated_at,acknowledged_by=NULL
    WHERE (a.message,a.product_id,a.account_id) IS DISTINCT FROM (excluded.message,excluded.product_id,excluded.account_id);
  END IF;
  IF log_action IS NOT NULL THEN
    INSERT INTO api_audits(id,source,product_id,action,result,detail)
    VALUES(gen_random_uuid()::text,'sync',aid,log_action,log_result,meta);
  END IF;
  RETURN NULL;
END
$$;
CREATE TRIGGER wlq_publication_log AFTER INSERT OR UPDATE OR DELETE ON xianyu_publications
FOR EACH ROW EXECUTE FUNCTION wlq_record_channel_event();
CREATE TRIGGER wlq_task_log AFTER INSERT OR UPDATE OF state ON xianyu_tasks
FOR EACH ROW EXECUTE FUNCTION wlq_record_channel_event();
CREATE TRIGGER wlq_mapping_log AFTER INSERT OR UPDATE OF state,account_id ON xianyu_product_mappings
FOR EACH ROW EXECUTE FUNCTION wlq_record_channel_event();

INSERT INTO xianyu_alerts(key,product_id,account_id,message)
SELECT 'publication/'||account_id,product_id,account_id,COALESCE(message,'闲鱼发布异常')
FROM xianyu_publications WHERE state IN ('failed','unknown','conflict')
UNION ALL SELECT 'task/'||id,product_id,NULL,COALESCE(message,'任务重试耗尽') FROM xianyu_tasks WHERE state='failed'
UNION ALL SELECT 'mapping/'||product_id||'/'||shop_id,product_id,account_id,'关联或内容冲突，请核对店铺商品 '||item_id
FROM xianyu_product_mappings WHERE state='conflict';
