ALTER TABLE "api_devices" ADD COLUMN "login_hash" TEXT,
  ADD COLUMN "login_until" TIMESTAMP(3),
  ADD COLUMN "permissions" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- Preserve existing grants, including the requirement for web approval.
UPDATE "api_devices" SET "permissions" =
  ARRAY['products','shops','edit','publish','upload','sync','price','batch','delete'] ||
  CASE WHEN "private_read" THEN ARRAY['cost','email'] ELSE ARRAY[]::TEXT[] END
WHERE "user_id" IS NOT NULL AND "revoked_at" IS NULL;
