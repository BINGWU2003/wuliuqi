// Uses a private, temporary Postgres container. Never connects to DATABASE_URL.
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
const name = "wlq-rehearsal-" + randomUUID();
const docker = (args, input) =>
  execFileSync("docker", args, {
    encoding: "utf8",
    input,
    timeout: 120000,
  }).trim();
const exec = (...args) => docker(["exec", name, ...args]);
const migrations = new URL("../prisma/migrations/", import.meta.url);
const sql = (input, db = "mirror_mock") =>
  docker(
    [
      "exec",
      "-i",
      name,
      "psql",
      "-X",
      "-qAt",
      "-v",
      "ON_ERROR_STOP=1",
      "-U",
      "mirror",
      db,
    ],
    input,
  );
const target = "20261219090000_product_mirror";
const load = (dir) =>
  readFileSync(new URL(dir + "/migration.sql", migrations), "utf8");
const fixture = readFileSync(
  new URL("./mirror-fixture.sql", import.meta.url),
  "utf8",
);
const fingerprint =
  "select md5(string_agg(row_to_json(p)::text,',' order by id)) from xianyu_products p;";
const verify = `
DO $$ BEGIN
IF (SELECT count(*) FROM xianyu_product_records)<>7
 OR (SELECT count(*) FROM product_sales)<>1
 OR NOT EXISTS(SELECT 1 FROM product_sales WHERE local_id=4 AND sold_price=15555 AND sold_at IS NULL)
 OR EXISTS(SELECT 1 FROM product_email_history)
 OR EXISTS(SELECT 1 FROM xianyu_product_records WHERE visible_in_shop)
 OR (SELECT count(*) FROM xianyu_migration_reviews)<>2
 OR EXISTS(SELECT 1 FROM mirror_legacy.xianyu_products o FULL JOIN xianyu_product_records n USING(id)
 WHERE (o.product_id,o.price,o.cost_price,o.email,o.serial_number,o.attributes,o.item_id,o.remote_status,o.publish_status,o.stock,o.show_in_shop,o.ignored)
 IS DISTINCT FROM (n.product_id,n.price,n.cost_price,n.email,n.serial_number,n.attributes,n.item_id,n.remote_status,n.publish_status,n.stock,n.show_in_shop,n.ignored))
 THEN RAISE EXCEPTION 'reconciliation failed'; END IF;
END $$;
SELECT id,product_id,remote_status,publish_status,price,review,sale_id FROM xianyu_product_records ORDER BY id;
`;
docker([
  "run",
  "--rm",
  "--network",
  "none",
  "-d",
  "--name",
  name,
  "-e",
  "POSTGRES_USER=mirror",
  "-e",
  "POSTGRES_DB=mirror_mock",
  "-e",
  "POSTGRES_PASSWORD=" + randomUUID(),
  "postgres:17-alpine",
]);
try {
  for (let i = 0; i < 60; i++) {
    if (
      exec(
        "sh",
        "-c",
        "pg_isready -h 127.0.0.1 -U mirror -d mirror_mock || true",
      ).includes("accepting connections")
    )
      break;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  const previous = readdirSync(migrations, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name < target)
    .map((d) => d.name)
    .sort();
  sql(previous.map(load).join("\n") + "\n" + fixture);
  sql(readFileSync(new URL("./mirror-preflight.sql", import.meta.url), "utf8"));
  const before = sql(fingerprint);
  exec(
    "pg_dump",
    "-U",
    "mirror",
    "-Fc",
    "-f",
    "/tmp/legacy.dump",
    "mirror_mock",
  );
  sql(load(target));
  console.log(
    "Checks",
    sql(readFileSync(new URL("./mirror-verify.sql", import.meta.url), "utf8")),
  );
  const upgrade = (db) => {
    const summary =
      "SELECT md5(string_agg(row_to_json(p)::text,',' ORDER BY id)) FROM xianyu_product_records p;";
    const beforeUpgrade = sql(summary, db);
    sql(load("20261219210000_publication_requests"), db);
    if (
      sql(summary, db) !== beforeUpgrade ||
      sql(
        "SELECT count(*) FROM product_extensions WHERE visibility_chosen;",
        db,
      ) !== "7" ||
      sql(
        "SELECT count(*) FROM xianyu_publish_templates WHERE version=1 AND validity='unchecked';",
        db,
      ) !== "1" ||
      sql("SELECT count(*) FROM publication_requests;", db) !== "0"
    )
      throw Error("Publication migration changed initial state");
  };
  upgrade("mirror_mock");
  const rows = sql(verify);
  console.log("First migration", rows);
  exec("createdb", "-U", "mirror", "restored_mock");
  exec(
    "pg_restore",
    "-U",
    "mirror",
    "--exit-on-error",
    "-d",
    "restored_mock",
    "/tmp/legacy.dump",
  );
  if (sql(fingerprint, "restored_mock") !== before)
    throw Error("Restored legacy records differ");
  sql(load(target), "restored_mock");
  upgrade("restored_mock");
  if (sql(verify, "restored_mock") !== rows) throw Error("Replay differs");
  console.log(
    "Legacy restore, second migration and all seven row comparisons passed",
  );
} finally {
  docker(["stop", "-t", "2", name]);
}
