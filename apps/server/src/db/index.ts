import fs from "node:fs";
import path from "node:path";
import { MIGRATIONS } from "./migrations.js";

export type Row = Record<string, any>;

/**
 * Minimal async database interface shared by the SQLite and Postgres drivers.
 * SQL uses `?` placeholders; the Postgres driver rewrites them to `$1, $2, …`.
 */
export interface Db {
  readonly kind: "sqlite" | "postgres";
  all<T = Row>(sql: string, ...params: unknown[]): Promise<T[]>;
  get<T = Row>(sql: string, ...params: unknown[]): Promise<T | undefined>;
  /** Returns the number of affected rows. */
  run(sql: string, ...params: unknown[]): Promise<number>;
  /** Run `fn` in a transaction; statements must go through the `tx` handle. */
  tx<T>(fn: (tx: Db) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/** Postgres when DATABASE_URL is set (e.g. Neon on Vercel), otherwise a local SQLite file. */
export async function openDb(opts: { databaseUrl?: string; sqlitePath: string }): Promise<Db> {
  const db = opts.databaseUrl ? await openPostgres(opts.databaseUrl) : await openSqlite(opts.sqlitePath);
  await migrate(db);
  return db;
}

// ---------------- SQLite (better-sqlite3) ----------------

async function openSqlite(file: string): Promise<Db> {
  // Imported lazily so serverless bundles that use Postgres never load the native module.
  const { default: Database } = await import("better-sqlite3");
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const sqlite = new Database(file);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  // better-sqlite3 is synchronous, so a transaction must not interleave with other requests:
  // queue transactions and make non-transaction statements wait for the active one.
  let chain: Promise<unknown> = Promise.resolve();
  let inTx = false;
  const norm = (params: unknown[]) => params.map((p) => (typeof p === "boolean" ? (p ? 1 : 0) : p));

  const raw: Omit<Db, "tx" | "close"> = {
    kind: "sqlite",
    async all(sql, ...p) {
      return sqlite.prepare(sql).all(...norm(p)) as any[];
    },
    async get(sql, ...p) {
      return sqlite.prepare(sql).get(...norm(p)) as any;
    },
    async run(sql, ...p) {
      return sqlite.prepare(sql).run(...norm(p)).changes;
    },
  };
  const wait = async () => {
    while (inTx) await chain;
  };
  const db: Db = {
    kind: "sqlite",
    all: async (sql, ...p) => (await wait(), raw.all(sql, ...p)),
    get: async (sql, ...p) => (await wait(), raw.get(sql, ...p)),
    run: async (sql, ...p) => (await wait(), raw.run(sql, ...p)),
    tx<T>(fn: (tx: Db) => Promise<T>): Promise<T> {
      const txDb: Db = { ...raw, tx: (f) => f(txDb), close: async () => {} } as Db;
      const result = chain.then(async () => {
        inTx = true;
        sqlite.exec("BEGIN IMMEDIATE");
        try {
          const out = await fn(txDb);
          sqlite.exec("COMMIT");
          return out;
        } catch (e) {
          sqlite.exec("ROLLBACK");
          throw e;
        } finally {
          inTx = false;
        }
      });
      chain = result.catch(() => {});
      return result;
    },
    async close() {
      sqlite.close();
    },
  };
  return db;
}

// ---------------- Postgres (pg) ----------------

/** `?` → `$n` (our SQL never contains literal question marks). */
const toPg = (sql: string) => {
  let i = 0;
  return sql.replace(/\?/g, () => `$${++i}`);
};

async function openPostgres(url: string): Promise<Db> {
  const { default: pg } = await import("pg");
  // Small pool: serverless instances are many and short-lived; use Neon's *pooled* connection string.
  const pool = new pg.Pool({ connectionString: url, max: Number(process.env.PG_POOL_MAX ?? 3), idleTimeoutMillis: 10_000 });
  type Q = { query: (sql: string, params: unknown[]) => Promise<{ rows: any[]; rowCount: number | null }> };
  const make = (c: Q, tx: Db["tx"]): Db => ({
    kind: "postgres",
    async all(sql, ...p) {
      return (await c.query(toPg(sql), p)).rows;
    },
    async get(sql, ...p) {
      return (await c.query(toPg(sql), p)).rows[0];
    },
    async run(sql, ...p) {
      return (await c.query(toPg(sql), p)).rowCount ?? 0;
    },
    tx,
    async close() {
      await pool.end();
    },
  });
  const db: Db = make(pool, async (fn) => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const txDb = make(client, (f) => f(txDb));
      const out = await fn(txDb);
      await client.query("COMMIT");
      return out;
    } catch (e) {
      await client.query("ROLLBACK").catch(() => {});
      throw e;
    } finally {
      client.release();
    }
  });
  return db;
}

// ---------------- migrations ----------------

async function migrate(db: Db): Promise<void> {
  await db.tx(async (tx) => {
    // Serialise concurrent cold starts on Postgres.
    if (tx.kind === "postgres") await tx.run("SELECT pg_advisory_xact_lock(724100)");
    await tx.run("CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)");
    const applied = new Set((await tx.all<{ name: string }>("SELECT name FROM _migrations")).map((r) => r.name));
    for (const m of MIGRATIONS) {
      if (applied.has(m.name)) continue;
      const sql = tx.kind === "postgres" ? m.postgres : m.sqlite;
      for (const stmt of sql.split(/;\s*$/m).map((s) => s.trim()).filter(Boolean)) await tx.run(stmt);
      await tx.run("INSERT INTO _migrations (name, applied_at) VALUES (?, ?)", m.name, new Date().toISOString());
    }
  });
}
