import assert from "node:assert/strict";
import test from "node:test";
import { deploy, migrationUrl } from "./deploy-migrations.mjs";

const production = {
  VERCEL: "1",
  VERCEL_ENV: "production",
  DATABASE_URL:
    "postgresql://user:p%40ss@aws-0-test.pooler.supabase.com:6543/postgres?sslmode=require&pgbouncer=true",
};

await test("local, preview and custom deployments never run migrations", () => {
  for (const env of [
    {},
    { ...production, VERCEL: undefined },
    { ...production, VERCEL_ENV: "preview" },
    { ...production, VERCEL_TARGET_ENV: "staging" },
  ])
    deploy(env, () => assert.fail("unexpected migration"));
});

await test("Supabase uses session pooling without changing the runtime URL", () => {
  const env = { ...production, VERCEL_TARGET_ENV: "production" };
  assert.equal(
    migrationUrl(env),
    "postgresql://user:p%40ss@aws-0-test.pooler.supabase.com:5432/postgres?sslmode=require",
  );
  assert.deepEqual(env.DATABASE_URL, production.DATABASE_URL);
  const direct = "postgresql://db.example.org:5432/app?schema=app";
  assert.equal(
    migrationUrl({ ...env, MIGRATION_DATABASE_URL: direct }),
    direct,
  );
});

await test("missing and unsupported connections stop production builds", () => {
  for (const DATABASE_URL of [
    undefined,
    "malformed",
    "https://example.org",
    "postgres://unknown:6543/db",
    "postgresql://db/app?pgbouncer=true",
  ])
    assert.throws(() => migrationUrl({ ...production, DATABASE_URL }));
});

await test("retry advisory lock contention only, with a bounded wait", () => {
  const busy = {
    status: 1,
    stderr: "P1002 Timed out trying to acquire a postgres advisory lock",
    stdout: "",
  };
  let calls = 0;
  deploy(production, () => (++calls === 1 ? busy : { status: 0 }));
  assert.equal(calls, 2);
  calls = 0;
  assert.throws(
    () =>
      deploy(production, () => {
        calls++;
        return busy;
      }),
    /P1002/,
  );
  assert.equal(calls, 4);
});

await test("SQL failures stop the build without exposing connection details", () => {
  let calls = 0;
  assert.throws(
    () =>
      deploy(production, () => {
        calls++;
        return {
          status: 1,
          stdout: production.DATABASE_URL,
          stderr: "Error: P3018",
        };
      }),
    (error) =>
      error.message.includes("P3018") && !error.message.includes("p%40ss"),
  );
  assert.equal(calls, 1);
});
