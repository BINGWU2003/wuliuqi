import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { parseEnv } from "node:util";

const load = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const postgres = createRequire(
  new URL("../../packages/db/package.json", import.meta.url),
)("postgres");
const { DATABASE_URL, RAG_DATABASE_URL } = parseEnv(
  load("../../apps/admin/.env"),
);
const identity = (url) => {
  const { host, username, pathname } = new URL(url);
  return [host, username, pathname];
};
assert.deepEqual(identity(DATABASE_URL), identity(RAG_DATABASE_URL));
const mode = process.argv[2] ?? "preview";
assert.ok(["preview", "apply", "verify"].includes(mode));
const sql = postgres(DATABASE_URL, {
  max: 1,
  prepare: false,
  connect_timeout: 15,
});
const expected = {
  sanguosha_accounts: 10,
  sanguosha_emails: 11,
  knowledge_bases: 1,
  knowledge_categories: 5,
  knowledge_articles: 3,
  faq_items: 5,
  knowledge_chunks: 7,
  rag_conversations: 76,
  rag_messages: 104,
  game_attribute_definitions: 5,
  sequence_counters: 1,
};
const counts = (rows) =>
  Object.fromEntries(rows.map((row) => [row.name, Number(row.rows)]));
const digest = (rows) =>
  Object.fromEntries(rows.map((row) => [row.name, [row.rows, row.digest]]));
try {
  await sql.begin(async (tx) => {
    const run = (name) => tx.unsafe(load(name + ".sql"));
    const verify = async () => {
      const [result] = await run("verify");
      assert.ok(Object.values(result).every(Boolean), "Active data remains");
      const archived = counts(await run("backup"));
      assert.deepEqual(archived, expected);
      console.log("Backup", archived);
    };
    if (mode === "verify") return verify();
    await tx.unsafe(
      "SET LOCAL lock_timeout = '4s'; SET LOCAL statement_timeout = '15s'; SET LOCAL idle_in_transaction_session_timeout = '30s'",
    );
    await tx.unsafe(
      "LOCK TABLE public.game_attribute_definitions, public.sequence_counters IN SHARE ROW EXCLUSIVE MODE",
    );
    const before = await run("precheck");
    console.log("Target", counts(before));
    assert.deepEqual(counts(before), expected);
    const kept = await run("preserved");
    console.log("Preserved", counts(kept));
    await tx
      .savepoint(async (sp) => {
        await sp.unsafe(load("retire.sql"));
        assert.deepEqual(
          digest(await sp.unsafe(load("backup.sql"))),
          digest(before),
        );
        await sp.unsafe(load("restore.sql"));
        assert.deepEqual(
          digest(await sp.unsafe(load("precheck.sql"))),
          digest(before),
        );
        throw new Error("rehearsal complete");
      })
      .catch((e) => {
        if (e.message !== "rehearsal complete") throw e;
      });
    console.log("Restore rehearsal passed");
    if (mode === "preview") return;
    await run("retire");
    await verify();
    assert.deepEqual(digest(await run("backup")), digest(before));
    assert.deepEqual(digest(await run("preserved")), digest(kept));
  });
  console.log(mode, "OK");
} catch (error) {
  console.error(error.code, error.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}
