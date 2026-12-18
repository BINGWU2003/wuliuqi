BEGIN;

-- Drop legacy triggers and trigger functions from multi-table sync architecture
DROP TRIGGER IF EXISTS wlq_log_task ON xianyu_tasks;
DROP TRIGGER IF EXISTS wlq_log_pub ON xianyu_publications;
DROP TRIGGER IF EXISTS wlq_log_mapping ON xianyu_product_mappings;
DROP TRIGGER IF EXISTS wlq_publication_log ON xianyu_publications;
DROP TRIGGER IF EXISTS wlq_task_log ON xianyu_tasks;
DROP TRIGGER IF EXISTS wlq_mapping_log ON xianyu_product_mappings;
DROP FUNCTION IF EXISTS wlq_sync_attempt();
DROP FUNCTION IF EXISTS wlq_record_channel_event();

-- Clear transient records and drop legacy 4-table product/mapping/publication/conflict schema
DELETE FROM api_approvals;
DELETE FROM xianyu_tasks;
DELETE FROM xianyu_alerts;
DELETE FROM xianyu_sync_logs;
DELETE FROM api_audits WHERE product_id IS NOT NULL OR source = 'sync';

DROP TABLE IF EXISTS xianyu_conflicts;
DROP TABLE IF EXISTS xianyu_publications;
DROP TABLE IF EXISTS xianyu_product_mappings;
DROP TABLE IF EXISTS codm_accounts;

-- Reset email bind statuses, account sequence counter, and sync cursors for clean re-sync
UPDATE codm_emails SET bind_status = 2 WHERE bind_status = 1;
UPDATE sequence_counters SET current_value = 0 WHERE counter_name = 'CODM_ACCOUNT';
UPDATE xianyu_sync SET cursor = 0, "fullDay" = '', lease = NULL, until = now() AT TIME ZONE 'UTC';

-- Rename account_id to local_id on alerts and sync logs
ALTER TABLE xianyu_alerts RENAME COLUMN account_id TO local_id;
DROP INDEX IF EXISTS xianyu_sync_logs_account_id_created_at_idx;
ALTER TABLE xianyu_sync_logs RENAME COLUMN account_id TO local_id;
CREATE INDEX xianyu_sync_logs_local_id_created_at_idx ON xianyu_sync_logs(local_id, created_at);

-- Create unified Xianyu-first product table
CREATE TABLE xianyu_products (
  id BIGSERIAL PRIMARY KEY,
  product_id VARCHAR(64) NOT NULL UNIQUE,
  item_id VARCHAR(64) UNIQUE,
  shop_id VARCHAR(64) NOT NULL REFERENCES xianyu_shops(id) ON DELETE RESTRICT,

  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  images JSONB NOT NULL DEFAULT '[]'::jsonb,
  price DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  xianyu_url VARCHAR(512),
  remote_status SMALLINT NOT NULL DEFAULT 21,
  publish_status SMALLINT,
  stock INTEGER NOT NULL DEFAULT 1,
  remote_update_time BIGINT NOT NULL DEFAULT 0,

  sync_state VARCHAR(32) NOT NULL DEFAULT 'synced',
  sync_message TEXT,
  sync_expected JSONB,
  last_synced_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  show_in_shop BOOLEAN NOT NULL DEFAULT FALSE,
  ignored BOOLEAN NOT NULL DEFAULT FALSE,
  serial_number VARCHAR(50) UNIQUE,
  attributes JSONB NOT NULL DEFAULT '{}'::jsonb,
  cost_price DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  sold_price DECIMAL(10, 2),
  sold_at TIMESTAMP(3),
  email VARCHAR(255),

  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX xianyu_products_shop_status_updated_idx
  ON xianyu_products(shop_id, remote_status, updated_at DESC);
CREATE INDEX xianyu_products_shop_visible_idx
  ON xianyu_products(show_in_shop, ignored, remote_status, updated_at DESC);
CREATE INDEX xianyu_products_list_idx
  ON xianyu_products(ignored, remote_status, updated_at DESC);
CREATE INDEX xianyu_products_email_idx
  ON xianyu_products(email);
CREATE INDEX xianyu_products_sync_state_idx
  ON xianyu_products(sync_state, last_synced_at);

ALTER TABLE xianyu_products ENABLE ROW LEVEL SECURITY;

COMMIT;
