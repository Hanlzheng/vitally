import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { openDatabase, databaseError } from "./database.mjs";
// A migration is a three-digit number, `_`, a lower-case name starting with a
// letter, and `.sql`. The name may carry digits later on, as the generated
// `NNN_intake_catalogue_<hash8>.sql` loads do.
export const isMigrationFile = (name) => /^\d{3}_[a-z][a-z0-9_]*\.sql$/.test(name);
// The migrations to look at, in order: every one, or those up to and including
// `through`, so an environment can stop between two migrations. `applied` holds
// the recorded names. Refused when there is no such file, or when a later one
// is already applied.
export function filesThrough(names, applied, through) {
  const sorted = names.toSorted();
  if (through === undefined) return sorted;
  if (!sorted.includes(through) || applied.some((name) => name > through))
    throw Object.assign(new Error("No such migration, or a later one is already applied."), {
      code: "MIGRATE_THROUGH",
    });
  return sorted.filter((name) => name <= through);
}
export async function migrate({ target = { kind: "test" }, through } = {}) {
  const client = await openDatabase(target);
  try {
    await client.query("begin");
    await client.query(
      "select pg_advisory_xact_lock(hashtextextended('vitally-schema-migrations',0))",
    );
    await client.query("create schema if not exists vitally_private");
    await client.query(
      "revoke all on schema vitally_private from public, anon, authenticated, service_role",
    );
    await client.query(
      "create table if not exists vitally_private.schema_migrations(name text primary key, digest text not null)",
    );
    const directory = new URL("../../supabase/migrations/", import.meta.url);
    const { createHash } = await import("node:crypto");
    const applied = await client.query("select name from vitally_private.schema_migrations");
    for (const name of filesThrough(
      (await readdir(directory)).filter(isMigrationFile),
      applied.rows.map((row) => row.name),
      through,
    )) {
      const sql = await readFile(new URL(name, directory), "utf8"),
        digest = createHash("sha256").update(sql).digest("hex");
      const existing = await client.query(
        "select digest from vitally_private.schema_migrations where name=$1",
        [name],
      );
      if (existing.rowCount) {
        if (existing.rows[0].digest !== digest)
          throw Object.assign(new Error("Applied migration differs."), {
            code: "MIGRATION_CHANGED",
          });
        continue;
      }
      await client.query(sql);
      await client.query(
        "insert into vitally_private.schema_migrations values($1,$2)",
        [name, digest],
      );
    }
    await client.query("commit");
    await client.query("notify pgrst,'reload schema'");
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw databaseError(error);
  } finally {
    await client.end();
  }
}
// Command line: no arguments or `--target test` for the isolated test stack,
// `--target classroom` for the classroom project. That target's own guard still
// decides whether anything runs. `--through <file>` stops after that migration.
export function parseMigrateArgs(argv) {
  const parsed = {};
  for (let i = 0; i < argv.length; i += 2) {
    const [option, value] = [argv[i], argv[i + 1]];
    if (option === "--target" && !parsed.kind && ["test", "classroom"].includes(value)) parsed.kind = value;
    else if (option === "--through" && !parsed.through && isMigrationFile(value)) parsed.through = value;
    else
      throw Object.assign(
        new Error("Usage: migrate.mjs [--target test|classroom] [--through <file>]"),
        { code: "MIGRATE_USAGE" },
      );
  }
  return { kind: "test", ...parsed };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let target, through;
  try {
    ({ through, ...target } = parseMigrateArgs(process.argv.slice(2)));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
  if (target)
    migrate({ target, through })
      .then(() => console.log(`Approved ${target.kind} migrations applied.`))
      .catch((error) => {
        console.error(`Migration failed (${error.code || "SERVER_ERROR"}).`);
        process.exitCode = 1;
      });
}
