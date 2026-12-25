import { readdir, readFile } from "node:fs/promises";
import pg from "pg";

export function createPool(connectionString: string) {
  const pool = new pg.Pool({ connectionString });
  // An idle connection dies when Postgres restarts. Unheard, that error ends the process.
  // The pool drops the connection and opens another for the next query.
  pool.on("error", (error) => console.error(`Database connection lost: ${error.message}`));
  return pool;
}

export async function transaction<T>(pool: pg.Pool, work: (db: pg.PoolClient) => Promise<T>) {
  const client = await pool.connect();
  try {
    await client.query("begin");
    const result = await work(client);
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

/** Applies each `.sql` file once, in name order. The lock serialises concurrent starts. */
export async function migrate(pool: pg.Pool) {
  const directory = new URL("../migrations/", import.meta.url);
  await transaction(pool, async (db) => {
    await db.query("select pg_advisory_xact_lock(727001)");
    await db.query(
      "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
    );
    for (const name of (await readdir(directory)).filter((f) => f.endsWith(".sql")).sort()) {
      const done = await db.query("select 1 from schema_migrations where name = $1", [name]);
      if (done.rowCount) continue;
      await db.query(await readFile(new URL(name, directory), "utf8"));
      await db.query("insert into schema_migrations (name) values ($1)", [name]);
    }
  });
}
