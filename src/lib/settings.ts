import "server-only";
import { all, get, run, type DB } from "@/lib/db";

export function getSetting(db: DB, key: string, fallback = ""): string {
  return get<{ value: string }>(db, "SELECT value FROM settings WHERE key = ?", key)?.value ?? fallback;
}

export function getSettings(db: DB): Record<string, string> {
  const out: Record<string, string> = {};
  for (const r of all<{ key: string; value: string }>(db, "SELECT key, value FROM settings")) out[r.key] = r.value;
  return out;
}

export function setSetting(db: DB, key: string, value: string) {
  run(
    db,
    "INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    key,
    value,
  );
}

/** Dealer's home state, used to choose CGST+SGST (same state) vs IGST. */
export function getDealerState(db: DB): string {
  return getSetting(db, "dealer_state", "Tamil Nadu");
}

export const SETTING_KEYS = [
  "dealer_name",
  "dealer_state",
  "dealer_gstin",
  "dealer_address",
  "dealer_phone",
  "dealer_email",
] as const;
