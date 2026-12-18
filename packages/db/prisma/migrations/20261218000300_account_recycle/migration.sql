ALTER TABLE "codm_accounts"
  ADD COLUMN "deleted_at" TIMESTAMP(3),
  ADD COLUMN "archived_email" VARCHAR(255),
  ADD COLUMN "publish_shop_ids" TEXT[] DEFAULT ARRAY[]::TEXT[];
CREATE INDEX "codm_accounts_deleted_at_id_idx" ON "codm_accounts"("deleted_at", "id");
ALTER TABLE "xianyu_publications" ADD COLUMN "sync_content" BOOLEAN NOT NULL DEFAULT false;
