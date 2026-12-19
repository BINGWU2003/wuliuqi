-- Read-only. Run against the pre-mirror schema before the approved cutover.
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '60s';
SELECT current_database(),current_timestamp, current_setting('server_version_num');
SELECT shop_id,remote_status,publish_status,count(*) AS products,
       count(email) AS bound, count(serial_number) AS numbered,
       count(*) FILTER (WHERE sold_price IS NOT NULL OR sold_at IS NOT NULL OR remote_status=33) AS review,
       sum(price) AS listed_yuan, sum(cost_price) AS cost_yuan
FROM xianyu_products GROUP BY 1,2,3 ORDER BY 1,2,3;
SELECT id,product_id,remote_status, publish_status,
  sold_at IS NOT NULL AS legacy_time,sold_price IS NOT NULL AS legacy_price,
  EXISTS(SELECT 1 FROM api_audits a WHERE a.product_id=p.id AND a.action='确认售出' AND a.actor IS NOT NULL AND a.result='成功') AS manual_evidence
FROM xianyu_products p WHERE sold_price IS NOT NULL OR sold_at IS NOT NULL OR remote_status=33 ORDER BY id;
SELECT state,source,count(*) FROM xianyu_tasks GROUP BY 1,2;
SELECT count(*) AS pending_approvals FROM api_approvals WHERE state='pending';
SELECT count(*) AS snapshot_required FROM xianyu_products WHERE sync_expected IS NOT NULL OR sync_state='verifying';
DO $$ BEGIN
 IF current_setting('server_version_num')::int<150000 OR to_regnamespace('mirror_legacy') IS NOT NULL
 THEN RAISE EXCEPTION 'Requires PostgreSQL 15+ with intact legacy schema'; END IF;
 IF EXISTS(SELECT 1 FROM xianyu_products p LEFT JOIN xianyu_shops s ON s.id=p.shop_id
 WHERE s.id IS NULL OR p.id NOT BETWEEN 1 AND 2147483647 OR p.product_id !~ '^[1-9][0-9]{0,18}$'
 OR p.price<0 OR p.cost_price<0 OR p.sold_price<0 OR p.stock<0
 OR p.price*100<>trunc(p.price*100) OR p.cost_price*100<>trunc(p.cost_price*100) OR p.sold_price*100<>trunc(p.sold_price*100))
 THEN RAISE EXCEPTION 'Invalid product, shop, local audit ID or money'; END IF;
 IF EXISTS(SELECT 1 FROM xianyu_products WHERE email IS NOT NULL GROUP BY email HAVING count(*)>1)
 THEN RAISE EXCEPTION 'Multiple products share an email, review ownership first'; END IF;
END $$;
ROLLBACK;
