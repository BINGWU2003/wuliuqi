CREATE TABLE "xianyu_publications" (
 "account_id" BIGINT PRIMARY KEY REFERENCES "codm_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "product_id" TEXT UNIQUE,
 "target" INTEGER NOT NULL,
 "state" TEXT NOT NULL,
 "version" INTEGER NOT NULL DEFAULT 1,
 "message" TEXT,
 "remote_time" BIGINT,
 "usernames" TEXT[] DEFAULT ARRAY[]::TEXT[],
 "updated_at" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "xianyu_publications_state_updated_at_idx" ON "xianyu_publications"("state","updated_at");
ALTER TABLE "xianyu_publications" ENABLE ROW LEVEL SECURITY;
