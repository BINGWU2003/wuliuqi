ALTER TABLE "xianyu_publications" ADD COLUMN "operation_id" TEXT;
UPDATE "xianyu_publications" SET "operation_id" = gen_random_uuid()::text;
ALTER TABLE "xianyu_publications" ALTER COLUMN "operation_id" SET NOT NULL;

-- CreateTable
CREATE TABLE "xianyu_sync" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "push" BOOLEAN NOT NULL DEFAULT true,
    "incremental" BOOLEAN NOT NULL DEFAULT true,
    "full" BOOLEAN NOT NULL DEFAULT true,
    "ai" BOOLEAN NOT NULL DEFAULT true,
    "minutes" INTEGER NOT NULL DEFAULT 5,
    "retries" INTEGER NOT NULL DEFAULT 5,
    "cursor" INTEGER NOT NULL DEFAULT 0,
    "fullDay" TEXT NOT NULL DEFAULT '',
    "lease" TEXT,
    "until" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "xianyu_sync_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "xianyu_tasks" (
    "id" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "product_id" TEXT,
    "start" INTEGER,
    "end" INTEGER,
    "page" INTEGER NOT NULL DEFAULT 1,
    "state" TEXT NOT NULL DEFAULT 'queued',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "due" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "message" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "xianyu_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "xianyu_conflicts" (
    "product_id" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "fields" TEXT[],
    "baseline" JSONB NOT NULL,
    "local" JSONB NOT NULL,
    "remote" JSONB NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "xianyu_conflicts_pkey" PRIMARY KEY ("product_id")
);

-- CreateTable
CREATE TABLE "xianyu_quota" (
    "key" TEXT NOT NULL,
    "count" BIGINT NOT NULL,

    CONSTRAINT "xianyu_quota_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "xianyu_tasks_state_due_idx" ON "xianyu_tasks"("state", "due");

-- CreateIndex
CREATE INDEX "xianyu_tasks_updated_at_idx" ON "xianyu_tasks"("updated_at");
ALTER TABLE "xianyu_sync" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "xianyu_tasks" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "xianyu_conflicts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "xianyu_quota" ENABLE ROW LEVEL SECURITY;
