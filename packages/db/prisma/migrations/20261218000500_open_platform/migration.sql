-- CreateTable
CREATE TABLE "api_devices" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "user_id" INTEGER,
    "kind" TEXT NOT NULL,
    "code_hash" TEXT,
    "user_code_hash" TEXT,
    "redirect" TEXT,
    "challenge" TEXT,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "next_poll" TIMESTAMP(3),
    "private_read" BOOLEAN NOT NULL DEFAULT false,
    "access_hash" TEXT,
    "refresh_hash" TEXT,
    "access_until" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "api_devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "api_approvals" (
    "id" TEXT NOT NULL,
    "device_id" TEXT NOT NULL,
    "changes" JSONB NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'pending',
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "api_approvals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "api_audits" (
    "id" TEXT NOT NULL,
    "actor" INTEGER,
    "device_id" TEXT,
    "action" TEXT NOT NULL,
    "result" TEXT NOT NULL,
    "product_id" INTEGER,
    "detail" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "api_audits_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "api_devices_code_hash_key" ON "api_devices"("code_hash");

-- CreateIndex
CREATE UNIQUE INDEX "api_devices_user_code_hash_key" ON "api_devices"("user_code_hash");

-- CreateIndex
CREATE UNIQUE INDEX "api_devices_access_hash_key" ON "api_devices"("access_hash");

-- CreateIndex
CREATE UNIQUE INDEX "api_devices_refresh_hash_key" ON "api_devices"("refresh_hash");

-- CreateIndex
CREATE INDEX "api_devices_user_id_expires_at_idx" ON "api_devices"("user_id", "expires_at");

-- CreateIndex
CREATE INDEX "api_approvals_device_id_state_idx" ON "api_approvals"("device_id", "state");

-- CreateIndex
CREATE INDEX "api_audits_created_at_idx" ON "api_audits"("created_at");

-- AddForeignKey
ALTER TABLE "api_devices" ADD CONSTRAINT "api_devices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "api_approvals" ADD CONSTRAINT "api_approvals_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "api_devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "api_devices" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "api_approvals" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "api_audits" ENABLE ROW LEVEL SECURITY;
