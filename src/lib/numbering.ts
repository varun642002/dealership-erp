import "server-only";
import { get, getDb, run, type DB } from "@/lib/db";

/**
 * Next document number, e.g. nextNumber(db, "INV") -> "INV-2026-0001". Counter is per name per calendar year.
 * Call inside the action transaction (the counter bump rolls back with it). `db` may be omitted.
 */
export function nextNumber(name: string, year?: number): string;
export function nextNumber(db: DB, name: string, year?: number): string;
export function nextNumber(a: DB | string, b?: string | number, c?: number): string {
  const db = typeof a === "string" ? getDb() : a;
  const name = typeof a === "string" ? a : (b as string);
  const yr = typeof a === "string" ? (b as number | undefined) : c;
  const year = yr ?? new Date().getFullYear();
  const key = `${name}-${year}`;
  run(db, "INSERT OR IGNORE INTO sequences(name, prefix, next_no) VALUES(?, ?, 1)", key, name);
  const row = get<{ n: number }>(db, "UPDATE sequences SET next_no = next_no + 1 WHERE name = ? RETURNING next_no - 1 AS n", key);
  return `${name}-${year}-${String(row!.n).padStart(4, "0")}`;
}
