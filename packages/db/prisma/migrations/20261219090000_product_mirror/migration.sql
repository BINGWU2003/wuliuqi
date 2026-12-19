-- Atomic offline cutover. Old tables remain available for verification.
BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL TIME ZONE 'UTC';
LOCK TABLE xianyu_products, xianyu_publish_templates, xianyu_shops IN ACCESS EXCLUSIVE MODE;
CREATE SCHEMA mirror_legacy;
ALTER TABLE xianyu_products SET SCHEMA mirror_legacy;
ALTER TABLE xianyu_shops SET SCHEMA mirror_legacy;
ALTER TABLE xianyu_publish_templates SET SCHEMA mirror_legacy;
ALTER TABLE xianyu_tasks ADD COLUMN metadata jsonb;
CREATE TABLE "xianyu_shops" (
    "authorize_id" TEXT NOT NULL,
    "user_name" TEXT NOT NULL,
    "shop_name" TEXT NOT NULL,
    "is_valid" BOOLEAN NOT NULL,
    "authorize_expires" BIGINT,
    "user_identity" TEXT,
    "user_nick" TEXT,
    "service_support" TEXT,
    "is_deposit_enough" BOOLEAN,
    "is_pro" BOOLEAN,
    "is_trial" BOOLEAN,
    "valid_end_time" BIGINT,
    "item_biz_types" TEXT,
    "raw_data" JSONB,
    "last_seen_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "xianyu_shops_pkey" PRIMARY KEY ("authorize_id")
);

CREATE TABLE "xianyu_products" (
    "id" BIGSERIAL NOT NULL,
    "product_id" TEXT NOT NULL,
    "product_status" INTEGER NOT NULL,
    "publish_status" INTEGER,
    "title" TEXT NOT NULL,
    "price" BIGINT NOT NULL,
    "original_price" BIGINT,
    "express_fee" BIGINT,
    "stock" INTEGER NOT NULL,
    "sold" INTEGER,
    "item_biz_type" INTEGER,
    "sp_biz_type" INTEGER,
    "channel_cat_id" TEXT,
    "channel_pv" JSONB,
    "detail_images" JSONB,
    "stuff_status" INTEGER,
    "outer_id" TEXT,
    "source" INTEGER,
    "spec_type" INTEGER,
    "district_id" INTEGER,
    "list_update_time" BIGINT,
    "create_time" BIGINT,
    "update_time" BIGINT NOT NULL,
    "online_time" BIGINT,
    "offline_time" BIGINT,
    "sold_time" BIGINT,
    "specify_publish_time" TEXT,
    "snapshot_id" TEXT,
    "last_synced_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "xianyu_products_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "product_extensions" (
    "local_id" BIGINT NOT NULL,
    "serial_number" TEXT,
    "show_in_shop" BOOLEAN NOT NULL DEFAULT false,
    "ignored" BOOLEAN NOT NULL DEFAULT false,
    "attributes" JSONB NOT NULL DEFAULT '{}',
    "cost_price" BIGINT,
    "email" TEXT,
    "remark" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_extensions_pkey" PRIMARY KEY ("local_id")
);

CREATE TABLE "product_sales" (
    "id" TEXT NOT NULL,
    "local_id" BIGINT NOT NULL,
    "sale_source" TEXT NOT NULL,
    "confirmation_method" TEXT NOT NULL,
    "sold_price" BIGINT,
    "cost_price_at_sale" BIGINT,
    "sold_at" TIMESTAMPTZ(3),
    "confirmed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmed_by" INTEGER,
    "event_key" TEXT NOT NULL,
    "remark" TEXT,
    "revoked_at" TIMESTAMPTZ(3),
    "revoked_by" INTEGER,
    "revoke_reason" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_sales_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "product_email_history" (
    "id" TEXT NOT NULL,
    "local_id" BIGINT NOT NULL,
    "old_email" TEXT,
    "new_email" TEXT,
    "actor" INTEGER,
    "reason" TEXT NOT NULL,
    "operation_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_email_history_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "xianyu_product_listings" (
    "local_id" BIGINT NOT NULL,
    "position" INTEGER NOT NULL,
    "authorize_id" TEXT,
    "user_name" TEXT NOT NULL,
    "item_id" TEXT,
    "status" INTEGER,
    "province" INTEGER,
    "city" INTEGER,
    "district" INTEGER,
    "title" TEXT,
    "content" TEXT,
    "images" JSONB,
    "white_images" TEXT,
    "service_support" TEXT,
    "express_way" INTEGER,
    "is_self_pickup" BOOLEAN,

    CONSTRAINT "xianyu_product_listings_pkey" PRIMARY KEY ("local_id","position")
);

CREATE TABLE "xianyu_product_snapshots" (
    "id" TEXT NOT NULL,
    "local_id" BIGINT NOT NULL,
    "source" TEXT NOT NULL,
    "payload_text" TEXT NOT NULL,
    "content_hash" TEXT NOT NULL,
    "observed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "xianyu_product_snapshots_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "xianyu_product_sync_state" (
    "local_id" BIGINT NOT NULL,
    "listing_cycle" INTEGER NOT NULL DEFAULT 0,
    "handled_sold_cycle" INTEGER,
    "in_cycle" BOOLEAN NOT NULL DEFAULT false,
    "baseline_complete" BOOLEAN NOT NULL DEFAULT false,
    "review" TEXT,
    "protection" TEXT,
    "sync_state" TEXT NOT NULL DEFAULT 'synced',
    "sync_message" TEXT,
    "sync_expected" JSONB,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "xianyu_product_sync_state_pkey" PRIMARY KEY ("local_id")
);

CREATE TABLE "xianyu_operations" (
    "id" TEXT NOT NULL,
    "product_id" TEXT,
    "action" TEXT NOT NULL,
    "actor" INTEGER,
    "expected" JSONB,
    "result" TEXT NOT NULL DEFAULT 'pending',
    "message" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "xianyu_operations_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "xianyu_migration_reviews" (
    "local_id" BIGINT NOT NULL,
    "evidence" JSONB NOT NULL,
    "resolved_at" TIMESTAMP(3),

    CONSTRAINT "xianyu_migration_reviews_pkey" PRIMARY KEY ("local_id")
);

CREATE TABLE "xianyu_publish_templates" (
    "id" TEXT NOT NULL,
    "authorize_id" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT '默认模板',
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "source_product_id" TEXT,
    "profile" JSONB NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "xianyu_publish_templates_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "xianyu_shops_user_identity_idx" ON "xianyu_shops"("user_identity");

CREATE UNIQUE INDEX "xianyu_products_product_id_key" ON "xianyu_products"("product_id");

CREATE INDEX "xianyu_products_product_status_update_time_id_idx" ON "xianyu_products"("product_status", "update_time", "id");

CREATE INDEX "xianyu_products_publish_status_id_idx" ON "xianyu_products"("publish_status", "id");

CREATE UNIQUE INDEX "product_extensions_serial_number_key" ON "product_extensions"("serial_number");

CREATE INDEX "product_extensions_email_idx" ON "product_extensions"("email");

CREATE UNIQUE INDEX "product_sales_event_key_key" ON "product_sales"("event_key");

CREATE INDEX "product_sales_local_id_confirmed_at_idx" ON "product_sales"("local_id", "confirmed_at");

CREATE UNIQUE INDEX "product_email_history_operation_id_key" ON "product_email_history"("operation_id");

CREATE INDEX "product_email_history_local_id_created_at_idx" ON "product_email_history"("local_id", "created_at");

CREATE INDEX "xianyu_product_listings_authorize_id_status_local_id_idx" ON "xianyu_product_listings"("authorize_id", "status", "local_id");

CREATE INDEX "xianyu_product_listings_item_id_idx" ON "xianyu_product_listings"("item_id");

CREATE INDEX "xianyu_product_snapshots_local_id_observed_at_idx" ON "xianyu_product_snapshots"("local_id", "observed_at");

CREATE INDEX "xianyu_operations_product_id_created_at_idx" ON "xianyu_operations"("product_id", "created_at");

CREATE UNIQUE INDEX "xianyu_publish_templates_authorize_id_name_key" ON "xianyu_publish_templates"("authorize_id", "name");

ALTER TABLE "product_extensions" ADD CONSTRAINT "product_extensions_local_id_fkey" FOREIGN KEY ("local_id") REFERENCES "xianyu_products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "product_sales" ADD CONSTRAINT "product_sales_local_id_fkey" FOREIGN KEY ("local_id") REFERENCES "xianyu_products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "product_email_history" ADD CONSTRAINT "product_email_history_local_id_fkey" FOREIGN KEY ("local_id") REFERENCES "xianyu_products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "xianyu_product_listings" ADD CONSTRAINT "xianyu_product_listings_local_id_fkey" FOREIGN KEY ("local_id") REFERENCES "xianyu_products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "xianyu_product_snapshots" ADD CONSTRAINT "xianyu_product_snapshots_local_id_fkey" FOREIGN KEY ("local_id") REFERENCES "xianyu_products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "xianyu_product_sync_state" ADD CONSTRAINT "xianyu_product_sync_state_local_id_fkey" FOREIGN KEY ("local_id") REFERENCES "xianyu_products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE xianyu_shops ENABLE ROW LEVEL SECURITY;
ALTER TABLE xianyu_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_extensions ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_email_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE xianyu_product_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE xianyu_product_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE xianyu_product_sync_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE xianyu_operations ENABLE ROW LEVEL SECURITY;
ALTER TABLE xianyu_migration_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE xianyu_publish_templates ENABLE ROW LEVEL SECURITY;

CREATE UNIQUE INDEX one_active_sale ON product_sales(local_id) WHERE revoked_at IS NULL;
CREATE UNIQUE INDEX one_default_template ON xianyu_publish_templates(authorize_id) WHERE is_default;
ALTER TABLE xianyu_products ADD CHECK (price>=0 AND original_price>=0 AND stock>=0);
ALTER TABLE product_extensions ADD CHECK (cost_price>=0);
ALTER TABLE product_sales ADD CHECK (sold_price>=0 AND (revoked_at IS NULL OR (revoked_by IS NOT NULL AND length(trim(revoke_reason))>0 AND revoke_reason IS NOT NULL)));

INSERT INTO xianyu_shops(authorize_id,user_name,shop_name,is_valid,updated_at)
 SELECT id,username,name,valid,updated_at FROM mirror_legacy.xianyu_shops;
INSERT INTO xianyu_publish_templates(id,authorize_id,source_product_id,profile,is_default,updated_at)
 SELECT 'legacy/'||shop_id,shop_id,product_id,profile,true,now() FROM mirror_legacy.xianyu_publish_templates;
INSERT INTO xianyu_products(id,product_id,title,price,product_status,publish_status,stock,update_time,last_synced_at,created_at,updated_at)
 SELECT id,product_id,title,(price*100)::bigint,remote_status,publish_status,stock,remote_update_time,last_synced_at,created_at,updated_at FROM mirror_legacy.xianyu_products;
SELECT setval('xianyu_products_id_seq',greatest(coalesce(max(id),0),
 (SELECT last_value FROM mirror_legacy.xianyu_products_id_seq)),true) FROM xianyu_products;
INSERT INTO product_extensions(local_id,serial_number,show_in_shop,ignored,attributes,cost_price,email,updated_at)
 SELECT id,serial_number,show_in_shop,ignored,attributes,(cost_price*100)::bigint,email,updated_at FROM mirror_legacy.xianyu_products;
INSERT INTO xianyu_product_listings(local_id,position,authorize_id,user_name,item_id,title,content,images)
 SELECT p.id,0,p.shop_id,s.username,p.item_id,p.title,p.description,p.images
 FROM mirror_legacy.xianyu_products p JOIN mirror_legacy.xianyu_shops s ON s.id=p.shop_id;

-- Only an explicit successful sale by an identified human proves a historical confirmation.
INSERT INTO product_sales(id,local_id,sale_source,confirmation_method,sold_price,confirmed_at,confirmed_by,event_key,updated_at)
 SELECT 'legacy/'||p.id,p.id,'unknown','migration',(p.sold_price*100)::bigint,a.created_at,a.actor,'migration/'||p.id,now()
 FROM mirror_legacy.xianyu_products p JOIN LATERAL (
   SELECT created_at,actor FROM api_audits WHERE product_id=p.id AND action='确认售出'
     AND actor IS NOT NULL AND result='成功' ORDER BY created_at DESC LIMIT 1
 ) a ON true WHERE p.sold_at IS NOT NULL AND p.email IS NULL;
INSERT INTO xianyu_migration_reviews(local_id,evidence)
 SELECT id,jsonb_build_object('soldAt',sold_at,'soldPrice',sold_price,'productStatus',remote_status)
 FROM mirror_legacy.xianyu_products WHERE sold_at IS NOT NULL OR sold_price IS NOT NULL OR remote_status=33;
INSERT INTO xianyu_product_sync_state(local_id,sync_state,sync_message,sync_expected,review,handled_sold_cycle,protection,updated_at)
 SELECT p.id,p.sync_state,p.sync_message,p.sync_expected,
 CASE WHEN r.local_id IS NOT NULL THEN 'history' END,
 CASE WHEN remote_status=33 THEN 0 END,'baseline',now()
 FROM mirror_legacy.xianyu_products p LEFT JOIN xianyu_migration_reviews r ON r.local_id=p.id;

-- Keep storage in integer cents. This read-only projection serves old clients in yuan.
CREATE VIEW xianyu_product_records WITH (security_invoker=true) AS
 SELECT p.id,p.product_id,l.item_id,coalesce(l.authorize_id,'') shop_id,
 coalesce(nullif(l.title,''),p.title) title,coalesce(l.content,'') description,coalesce(l.images,'[]'::jsonb) images,
 p.price/100.0 price,p.original_price/100.0 original_price,p.spec_type,p.item_biz_type,p.snapshot_id,
 'https://www.goofish.com/item?id='||l.item_id xianyu_url,p.product_status remote_status,
 p.publish_status,p.stock,p.update_time remote_update_time,s.sync_state,s.sync_message,s.sync_expected,p.last_synced_at,
 e.show_in_shop,e.ignored,e.serial_number,e.attributes,e.cost_price/100.0 cost_price,e.email,e.remark,
 a.id sale_id,a.sale_source,a.sold_price/100.0 sold_price,a.sold_at,a.confirmed_at,a.cost_price_at_sale/100.0 sale_cost,
 s.review,s.protection,s.listing_cycle cycle,
 coalesce(e.show_in_shop AND NOT e.ignored AND a.id IS NULL AND s.baseline_complete
   AND s.protection IS NULL AND s.review IS DISTINCT FROM 'history'
   AND p.product_status=22 AND p.publish_status=3 AND p.stock>0 AND l.status=1
   AND l.item_id IS NOT NULL AND l.authorize_id IS NOT NULL AND l.active_count=1
   AND coalesce(s.sync_expected->>'action','') NOT IN ('publish','downShelf','sell','delete'),false) visible_in_shop,
 p.created_at,greatest(p.updated_at,e.updated_at,s.updated_at,a.updated_at) updated_at
 FROM xianyu_products p JOIN product_extensions e ON e.local_id=p.id
 JOIN xianyu_product_sync_state s ON s.local_id=p.id
 LEFT JOIN product_sales a ON a.local_id=p.id AND a.revoked_at IS NULL
 LEFT JOIN LATERAL (
  SELECT r.*,count(*) FILTER(WHERE status=1) OVER () active_count,count(*) OVER () row_count
  FROM xianyu_product_listings r WHERE r.local_id=p.id
  ORDER BY (r.status=1) DESC NULLS LAST,r.position LIMIT 1
 ) l ON l.row_count=1 OR l.active_count=1;

DO $$
BEGIN
 IF EXISTS(SELECT 1 FROM mirror_legacy.xianyu_products o FULL JOIN xianyu_product_records n USING(id)
   WHERE o.id IS NULL OR n.id IS NULL OR
   (o.product_id,o.price,o.cost_price,o.serial_number,o.email,o.attributes,o.show_in_shop,o.ignored,o.remote_status,o.item_id)
   IS DISTINCT FROM (n.product_id,n.price,n.cost_price,n.serial_number,n.email,n.attributes,n.show_in_shop,n.ignored,n.remote_status,n.item_id))
 THEN RAISE EXCEPTION 'Mirror verification failed'; END IF;
END $$;
COMMIT;
