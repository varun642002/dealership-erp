import "server-only";
import { run, type DB } from "@/lib/db";

export type AuditEntry = {
  userId?: number | null;
  userName?: string | null;
  /** dotted verb, e.g. "user.create", "invoice.cancel", "auth.login" */
  action: string;
  entity?: string | null;
  entityId?: string | number | null;
  detail?: unknown;
};

/** Keys whose values are never stored in audit detail (applies to the default defineAction row too). */
const SENSITIVE = /cred|pass|secret|token|hash|pw/i;

const MAX_DETAIL_STRING = 200;

function redact(value: unknown): unknown {
  if (typeof value === "string") return value.length > MAX_DETAIL_STRING ? value.slice(0, MAX_DETAIL_STRING) : value;
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, SENSITIVE.test(k) ? "[redacted]" : redact(v)]),
    );
  }
  return value;
}

/** Append an audit row. Pass the same `db` as the surrounding transaction so it commits/rolls back with it. */
export function audit(db: DB, entry: AuditEntry): void {
  run(
    db,
    "INSERT INTO audit_log(user_id, user_name, action, entity, entity_id, detail) VALUES(?,?,?,?,?,?)",
    entry.userId ?? null,
    entry.userName ?? null,
    entry.action,
    entry.entity ?? null,
    entry.entityId == null ? null : String(entry.entityId),
    entry.detail === undefined ? null : JSON.stringify(redact(entry.detail)),
  );
}
