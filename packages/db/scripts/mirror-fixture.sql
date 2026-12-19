-- Synthetic input for the disposable rehearsal database only.
DO $$ BEGIN IF current_database() <> 'mirror_mock' THEN RAISE EXCEPTION 'Test database required'; END IF; END $$;
INSERT INTO xianyu_shops VALUES ('101','seller','店铺',true,now());
INSERT INTO xianyu_products(id,product_id,shop_id,item_id,title,price,remote_status,publish_status,remote_update_time,show_in_shop,attributes,cost_price,sold_at,sold_price,serial_number,email,updated_at)
SELECT i, (9007199254740992+i)::text,'101',(9100000000000000+i)::text,'测试'||i,199.99,
 (array[22,31,33,33,23,-1,21])[i],(array[3,4,4,4,5,4,2])[i],1700000000,true,'{"key":"value"}',0.01,
 CASE WHEN i IN (3,4) THEN now() END, CASE WHEN i=4 THEN 155.55 END,'#TEST-'||i,
 CASE WHEN i=1 THEN 'example@test.invalid' END,now() FROM generate_series(1,7) i;
INSERT INTO api_audits(id,actor,action,result,product_id) VALUES ('fixture',1,'确认售出','成功',4);
INSERT INTO xianyu_publish_templates VALUES ('101','9007199254740993','{}');
