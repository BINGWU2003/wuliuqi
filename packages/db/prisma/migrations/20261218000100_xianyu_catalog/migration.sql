-- CreateTable
CREATE TABLE "xianyu_shops" (
    "id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "valid" BOOLEAN NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "xianyu_shops_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "xianyu_product_mappings" (
    "product_id" TEXT NOT NULL,
    "shop_id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "account_id" BIGINT,
    "state" TEXT NOT NULL,
    "remote" JSONB NOT NULL,
    "snapshot" JSONB,
    "remote_time" BIGINT NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "xianyu_product_mappings_pkey" PRIMARY KEY ("product_id","shop_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "xianyu_product_mappings_item_id_key" ON "xianyu_product_mappings"("item_id");

-- CreateIndex
CREATE INDEX "xianyu_product_mappings_state_updated_at_idx" ON "xianyu_product_mappings"("state", "updated_at");

-- CreateIndex
CREATE UNIQUE INDEX "xianyu_product_mappings_account_id_shop_id_key" ON "xianyu_product_mappings"("account_id", "shop_id");

-- AddForeignKey
ALTER TABLE "xianyu_product_mappings" ADD CONSTRAINT "xianyu_product_mappings_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "codm_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "xianyu_product_mappings" ADD CONSTRAINT "xianyu_product_mappings_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "xianyu_shops"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "xianyu_shops" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "xianyu_product_mappings" ENABLE ROW LEVEL SECURITY;
