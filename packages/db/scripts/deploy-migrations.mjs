/* global console, process, URL */
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const db = fileURLToPath(new URL("../", import.meta.url));

export function migrationUrl(env) {
  if (
    env.VERCEL !== "1" ||
    env.VERCEL_ENV !== "production" ||
    (env.VERCEL_TARGET_ENV && env.VERCEL_TARGET_ENV !== "production")
  )
    return null;

  const raw = env.MIGRATION_DATABASE_URL?.trim() || env.DATABASE_URL?.trim();
  if (!raw || !URL.canParse(raw))
    throw new Error("Missing or invalid production database URL");
  const url = new URL(raw);
  if (!["postgres:", "postgresql:"].includes(url.protocol) || !url.hostname)
    throw new Error("Expected a PostgreSQL migration connection");

  // Prisma's advisory lock needs a stable session, unlike runtime queries.
  if (url.hostname.endsWith(".pooler.supabase.com") && url.port === "6543") {
    url.port = "5432";
    url.searchParams.delete("pgbouncer");
  }
  if (url.port === "6543" || url.searchParams.get("pgbouncer") === "true")
    throw new Error(
      "Set MIGRATION_DATABASE_URL to a direct or session connection",
    );
  return url.href;
}

function runPrisma(databaseUrl, command = "deploy") {
  const require = createRequire(import.meta.url);
  const manifest = require.resolve("prisma/package.json");
  const cli = resolve(dirname(manifest), require(manifest).bin.prisma);
  return spawnSync(process.execPath, [cli, "migrate", command], {
    cwd: db,
    env: { ...process.env, DATABASE_URL: databaseUrl },
    encoding: "utf8",
    timeout: 180000,
  });
}

export function deploy(env, run = runPrisma) {
  const url = migrationUrl(env);
  if (!url) return;
  console.log("[db] Running prisma migrate deploy");
  for (let attempt = 1; attempt <= 4; attempt++) {
    const result = run(url);
    if (result.status === 0) {
      console.log("[db] Migrations complete");
      return;
    }
    // Prisma waits 10s for its PostgreSQL lock. Retry only that timeout.
    const output = result.stdout + "\n" + result.stderr;
    const code =
      output.match(/\bP\d{4}\b/)?.[0] ?? result.error?.code ?? "unknown";
    if (code === "P1002" && /advisory lock/i.test(output) && attempt < 4) {
      console.log("[db] Waiting for concurrent migration");
      continue;
    }
    // Raw Prisma output may contain database connection details.
    throw new Error(
      `Prisma migrate deploy failed (${code}). Check migration status before redeploying.`,
    );
  }
}

// Both Next builds run this entry point. Never let a build perform the mirror cutover.
if (import.meta.main && migrationUrl(process.env)) {
  const result = runPrisma(migrationUrl(process.env), "status");
  if (result.status !== 0)
    throw new Error(
      "Database migrations pending or unavailable. Complete the reviewed offline migration before deploying.",
    );
}
