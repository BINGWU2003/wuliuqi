-- Read-only. Run immediately after migration, before processing inbound events.
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT o.id AS old_id,n.id AS new_id,o.product_id,n.product_id
FROM mirror_legacy.xianyu_products o FULL JOIN xianyu_product_records n USING(id)
WHERE (o.product_id,o.price,o.cost_price,o.email,o.serial_number,o.attributes,o.item_id,o.remote_status,o.publish_status,o.stock,o.show_in_shop,o.ignored,o.remote_update_time,o.images,o.description)
 IS DISTINCT FROM (n.product_id,n.price,n.cost_price,n.email,n.serial_number,n.attributes,n.item_id,n.remote_status,n.publish_status,n.stock,n.show_in_shop,n.ignored,n.remote_update_time,n.images,n.description);
SELECT count(*) AS total,count(email) AS bound,count(serial_number) AS numbered,count(sale_id) AS confirmed,
 count(*) FILTER (WHERE visible_in_shop) AS visible,count(review) AS reviews FROM xianyu_product_records;
SELECT local_id,evidence->>'productStatus' AS product_status FROM xianyu_migration_reviews WHERE resolved_at IS NULL ORDER BY local_id;
SELECT local_id FROM product_sales WHERE revoked_at IS NULL GROUP BY local_id HAVING count(*)>1;
SELECT count(*) AS email_events FROM product_email_history;
ROLLBACK;
