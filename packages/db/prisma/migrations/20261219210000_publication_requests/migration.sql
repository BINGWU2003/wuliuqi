BEGIN;
SET LOCAL lock_timeout = '10s';
ALTER TABLE xianyu_publish_templates
 ADD COLUMN version integer NOT NULL DEFAULT 1,
 ADD COLUMN validity text NOT NULL DEFAULT 'unchecked',
 ADD COLUMN issue text, ADD COLUMN checked_at timestamp(3), ADD COLUMN check_error text;
ALTER TABLE product_extensions ADD COLUMN visibility_chosen boolean NOT NULL DEFAULT true;
ALTER TABLE product_extensions ALTER COLUMN visibility_chosen SET DEFAULT false;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM product_extensions WHERE email IS NOT NULL GROUP BY email HAVING count(*) > 1)
 THEN RAISE EXCEPTION 'Duplicate email assignments require manual review'; END IF;
END $$;
CREATE UNIQUE INDEX one_product_per_email ON product_extensions(email) WHERE email IS NOT NULL;
CREATE TABLE publication_requests (
 id text PRIMARY KEY, owner text NOT NULL, actor integer, shop_id text NOT NULL,
 request_id text NOT NULL, digest text NOT NULL, snapshot jsonb NOT NULL, pending jsonb,
 stage text NOT NULL, product_id text UNIQUE, message text,
 created_at timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at timestamp(3) NOT NULL,
 UNIQUE(owner,shop_id,request_id)
);
CREATE INDEX publication_requests_stage_updated_at_idx ON publication_requests(stage,updated_at);
ALTER TABLE publication_requests ENABLE ROW LEVEL SECURITY;
COMMIT;
