import "server-only";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export type DB = DatabaseSync;
export type SqlValue = string | number | bigint | null | Uint8Array;

type Holder = {
  db?: DB;
  init?: Promise<void>;
};

const g = globalThis as unknown as { __erpDb?: Holder };
const holder: Holder = (g.__erpDb ??= {});

function dbPath() {
  return process.env.ERP_DB_PATH ?? path.join(process.cwd(), "data", "erp.db");
}

export function migrate(db: DB) {
  const schema = fs.readFileSync(path.join(process.cwd(), "src", "lib", "db", "schema.sql"), "utf8");
  db.exec(schema);
  // Additive migrations for databases created before a column existed (CREATE TABLE IF NOT EXISTS does not alter).
  const userCols = db.prepare("PRAGMA table_info(users)").all() as { name: string }[];
  if (!userCols.some((c) => c.name === "session_version")) {
    db.exec("ALTER TABLE users ADD COLUMN session_version INTEGER NOT NULL DEFAULT 0");
  }
}

/** Cached connection. Opens the file, applies pragmas, runs the (idempotent) schema. Seeding: see initDb(). */
export function getDb(): DB {
  if (holder.db) return holder.db;
  const file = dbPath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA foreign_keys = ON");
  db.exec("PRAGMA busy_timeout = 5000");
  migrate(db);
  holder.db = db;
  void initDb();
  return db;
}

/** Idempotent: migrates and seeds an empty database once. Called from instrumentation.ts at server boot. */
export function initDb(): Promise<void> {
  const db = getDb(); // may itself start seeding on first open
  if (!holder.init) {
    holder.init = seedIfEmpty(db).catch((err) => {
      holder.init = undefined;
      console.error("[db] seeding failed", err);
      throw err;
    });
  }
  return holder.init;
}

export async function seedIfEmpty(db: DB) {
  const row = db.prepare("SELECT COUNT(*) AS n FROM users").get() as { n: number };
  if (row.n > 0) return;
  const { runSeeds } = await import("./seed");
  db.exec("BEGIN IMMEDIATE");
  try {
    await runSeeds(db);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

/** Run fn inside BEGIN IMMEDIATE/COMMIT, ROLLBACK on throw. Not re-entrant: never nest. */
export function withTransaction<T>(db: DB, fn: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch {
      /* already rolled back */
    }
    throw err;
  }
}

// node:sqlite returns null-prototype row objects, which React cannot pass to client components.
// These helpers return plain objects.
export function all<T = Record<string, unknown>>(db: DB, sql: string, ...params: SqlValue[]): T[] {
  return db.prepare(sql).all(...params).map((r) => ({ ...r })) as T[];
}

export function get<T = Record<string, unknown>>(db: DB, sql: string, ...params: SqlValue[]): T | undefined {
  const r = db.prepare(sql).get(...params);
  return r ? ({ ...r } as T) : undefined;
}

export function run(db: DB, sql: string, ...params: SqlValue[]): { changes: number; lastInsertRowid: number } {
  const r = db.prepare(sql).run(...params);
  return { changes: Number(r.changes), lastInsertRowid: Number(r.lastInsertRowid) };
}
