/**
 * Customer & CRM data layer. Plain synchronous functions that take the shared `db`; safe to call from other modules
 * (inside a defineAction handler or a server component). Only relative runtime imports so it can run under node:test.
 */
import type { DB, SqlValue } from "@/lib/db";
import {
  ENQUIRY_STATUS_RANK,
  customerCode,
  isEnquiryStatus,
  normalizePhone,
  type EnquiryStatus,
} from "./constants.ts";
import { UserError } from "../errors.ts";

export * from "./constants.ts";

function all<T>(db: DB, sql: string, ...params: SqlValue[]): T[] {
  return db.prepare(sql).all(...params).map((r) => ({ ...r })) as T[];
}
function get<T>(db: DB, sql: string, ...params: SqlValue[]): T | undefined {
  const r = db.prepare(sql).get(...params);
  return r ? ({ ...r } as T) : undefined;
}
function run(db: DB, sql: string, ...params: SqlValue[]): { changes: number; lastInsertRowid: number } {
  const r = db.prepare(sql).run(...params);
  return { changes: Number(r.changes), lastInsertRowid: Number(r.lastInsertRowid) };
}
/** Tables owned by other modules: never let a missing/changed table break a CRM page. */
function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}
function likeEscape(s: string): string {
  return s.replace(/[\\%_]/g, (m) => "\\" + m);
}
const PHONE_SQL = (col: string) => `REPLACE(REPLACE(${col},' ',''),'-','')`;

/* ------------------------------------------------------------------ customers */

export type Customer = {
  id: number;
  name: string;
  phone: string;
  village: string | null;
  district: string | null;
  state: string | null;
  gstin: string | null;
  land_acres: number | null;
  crops: string | null;
  email: string | null;
  farmer_type: string | null;
  preferred_machinery: string | null;
  created_at: string;
};

export type CustomerInput = {
  name: string;
  phone: string;
  village: string | null;
  district: string | null;
  state: string | null;
  gstin: string | null;
  land_acres: number | null;
  crops: string | null;
  email: string | null;
  farmer_type: string | null;
  preferred_machinery: string | null;
};

export type CustomerOption = { id: number; name: string; phone: string; village: string | null; district: string | null; label: string };

/** All customers for pickers (id, name, phone, village + a ready-made label). */
export function getCustomerOptions(db: DB): CustomerOption[] {
  return all<Omit<CustomerOption, "label">>(
    db,
    "SELECT id, name, phone, village, district FROM customers ORDER BY name COLLATE NOCASE",
  ).map((c) => ({ ...c, label: `${c.name} - ${c.phone}${c.village ? " - " + c.village : ""}` }));
}

export function getCustomerById(db: DB, id: number): Customer | undefined {
  return get<Customer>(db, "SELECT * FROM customers WHERE id = ?", id);
}

export type CustomerFilter = { q?: string; farmerType?: string; district?: string };

function customerWhere(f: CustomerFilter): { where: string; params: SqlValue[] } {
  const clauses: string[] = [];
  const params: SqlValue[] = [];
  const q = f.q?.trim();
  if (q) {
    const like = `%${likeEscape(q)}%`;
    const phoneLike = `%${likeEscape(normalizePhone(q))}%`;
    clauses.push(`(c.name LIKE ? ESCAPE '\\' OR c.village LIKE ? ESCAPE '\\' OR ${PHONE_SQL("c.phone")} LIKE ? ESCAPE '\\')`);
    params.push(like, like, phoneLike);
  }
  if (f.farmerType) {
    clauses.push("c.farmer_type = ?");
    params.push(f.farmerType);
  }
  if (f.district) {
    clauses.push("c.district = ?");
    params.push(f.district);
  }
  return { where: clauses.length ? "WHERE " + clauses.join(" AND ") : "", params };
}

export type CustomerListRow = Customer & { outstanding: number; invoice_count: number };

export function listCustomers(db: DB, f: CustomerFilter = {}, limit = 25, offset = 0): CustomerListRow[] {
  const { where, params } = customerWhere(f);
  const base = `SELECT c.*,
      (SELECT COALESCE(SUM(i.total - i.paid), 0) FROM invoices i WHERE i.customer_id = c.id AND i.status <> 'cancelled') AS outstanding,
      (SELECT COUNT(*) FROM invoices i WHERE i.customer_id = c.id AND i.status <> 'cancelled') AS invoice_count
    FROM customers c ${where} ORDER BY c.name COLLATE NOCASE, c.id LIMIT ? OFFSET ?`;
  try {
    return all<CustomerListRow>(db, base, ...params, limit, offset);
  } catch {
    const rows = all<Customer>(db, `SELECT c.* FROM customers c ${where} ORDER BY c.name COLLATE NOCASE, c.id LIMIT ? OFFSET ?`, ...params, limit, offset);
    return rows.map((c) => ({ ...c, outstanding: 0, invoice_count: 0 }));
  }
}

export function countCustomers(db: DB, f: CustomerFilter = {}): number {
  const { where, params } = customerWhere(f);
  return get<{ n: number }>(db, `SELECT COUNT(*) AS n FROM customers c ${where}`, ...params)?.n ?? 0;
}

export function listDistricts(db: DB): string[] {
  return all<{ district: string }>(
    db,
    "SELECT DISTINCT district FROM customers WHERE district IS NOT NULL AND district <> '' ORDER BY district COLLATE NOCASE",
  ).map((r) => r.district);
}

/** Customers whose phone number matches (spaces/hyphens ignored). */
export function findCustomersByPhone(db: DB, phone: string, excludeId?: number): { id: number; name: string; phone: string }[] {
  return all<{ id: number; name: string; phone: string }>(
    db,
    `SELECT id, name, phone FROM customers WHERE ${PHONE_SQL("phone")} = ? AND id <> ? ORDER BY id`,
    normalizePhone(phone),
    excludeId ?? -1,
  );
}

function duplicatePhoneError(dup: { id: number; name: string }): UserError {
  const msg = `${dup.name} (${customerCode(dup.id)}) already uses this phone number.`;
  return new UserError(msg, { phone: msg });
}

/** Insert a customer. Blocks a duplicate phone unless allowDuplicate is true. Returns the new id. */
export function createCustomer(db: DB, input: CustomerInput, opts: { allowDuplicate?: boolean } = {}): number {
  const phone = normalizePhone(input.phone);
  if (!opts.allowDuplicate) {
    const dup = findCustomersByPhone(db, phone)[0];
    if (dup) throw duplicatePhoneError(dup);
  }
  return run(
    db,
    `INSERT INTO customers(name, phone, village, district, state, gstin, land_acres, crops, email, farmer_type, preferred_machinery)
     VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
    input.name, phone, input.village, input.district, input.state, input.gstin, input.land_acres, input.crops,
    input.email, input.farmer_type, input.preferred_machinery,
  ).lastInsertRowid;
}

export function updateCustomer(db: DB, id: number, input: CustomerInput, opts: { allowDuplicate?: boolean } = {}): void {
  if (!getCustomerById(db, id)) throw new UserError("Customer not found.");
  const phone = normalizePhone(input.phone);
  if (!opts.allowDuplicate) {
    const dup = findCustomersByPhone(db, phone, id)[0];
    if (dup) throw duplicatePhoneError(dup);
  }
  run(
    db,
    `UPDATE customers SET name=?, phone=?, village=?, district=?, state=?, gstin=?, land_acres=?, crops=?, email=?, farmer_type=?, preferred_machinery=?
     WHERE id = ?`,
    input.name, phone, input.village, input.district, input.state, input.gstin, input.land_acres, input.crops,
    input.email, input.farmer_type, input.preferred_machinery, id,
  );
}

export type CustomerSummary = { outstanding: number; billed: number; invoiceCount: number; openEnquiries: number; serviceJobs: number };

export function getCustomerSummary(db: DB, id: number): CustomerSummary {
  const inv = safe(
    () =>
      get<{ outstanding: number; billed: number; n: number }>(
        db,
        `SELECT COALESCE(SUM(total - paid), 0) AS outstanding, COALESCE(SUM(total), 0) AS billed, COUNT(*) AS n
         FROM invoices WHERE customer_id = ? AND status <> 'cancelled'`,
        id,
      ),
    undefined,
  );
  const open = get<{ n: number }>(db, "SELECT COUNT(*) AS n FROM enquiries WHERE customer_id = ? AND status NOT IN ('won','lost')", id)?.n ?? 0;
  const jobs = safe(() => get<{ n: number }>(db, "SELECT COUNT(*) AS n FROM service_jobs WHERE customer_id = ?", id)?.n ?? 0, 0);
  return { outstanding: inv?.outstanding ?? 0, billed: inv?.billed ?? 0, invoiceCount: inv?.n ?? 0, openEnquiries: open, serviceJobs: jobs };
}

export type PurchaseItem = { id: number; invoice_id: number; description: string; qty: number; rate: number; total: number };
export type PurchaseInvoice = { id: number; no: string; date: string; total: number; paid: number; status: string; items: PurchaseItem[] };

/** Invoices (with line items) for a customer, newest first. Empty if the sales module has no data. */
export function getCustomerPurchases(db: DB, customerId: number): PurchaseInvoice[] {
  return safe(() => {
    const invoices = all<Omit<PurchaseInvoice, "items">>(
      db,
      "SELECT id, no, date, total, paid, status FROM invoices WHERE customer_id = ? ORDER BY date DESC, id DESC",
      customerId,
    );
    if (!invoices.length) return [];
    const items = all<PurchaseItem>(
      db,
      `SELECT ii.id, ii.invoice_id, ii.description, ii.qty, ii.rate, ii.total FROM invoice_items ii
       JOIN invoices i ON i.id = ii.invoice_id WHERE i.customer_id = ? ORDER BY ii.id`,
      customerId,
    );
    return invoices.map((inv) => ({ ...inv, items: items.filter((it) => it.invoice_id === inv.id) }));
  }, []);
}

export type CustomerJob = {
  id: number;
  job_no: string;
  status: string;
  type: string;
  complaint: string;
  opened_at: string;
  total: number;
  machine: string | null;
};

export function getCustomerServiceJobs(db: DB, customerId: number): CustomerJob[] {
  return safe(
    () =>
      all<CustomerJob>(
        db,
        `SELECT j.id, j.job_no, j.status, j.type, j.complaint, j.opened_at, j.total, p.name AS machine
         FROM service_jobs j
         LEFT JOIN machine_units mu ON mu.id = j.machine_unit_id
         LEFT JOIN products p ON p.id = mu.product_id
         WHERE j.customer_id = ? ORDER BY j.opened_at DESC, j.id DESC`,
        customerId,
      ),
    [],
  );
}

/* ------------------------------------------------------------------ enquiries */

export type EnquiryRow = {
  id: number;
  customer_id: number;
  customer_name: string;
  customer_phone: string;
  product_id: number | null;
  product_name: string | null;
  source: string | null;
  status: EnquiryStatus;
  budget: number | null;
  assigned_to: number | null;
  assigned_name: string | null;
  notes: string | null;
  created_at: string;
  next_followup: string | null;
};

export type EnquiryFilter = { status?: string; assignedTo?: number; source?: string; q?: string; customerId?: number };

const ENQUIRY_SELECT = `SELECT e.id, e.customer_id, c.name AS customer_name, c.phone AS customer_phone, e.product_id, p.name AS product_name,
    e.source, e.status, e.budget, e.assigned_to, u.name AS assigned_name, e.notes, e.created_at,
    (SELECT MIN(f.due_date) FROM followups f WHERE f.enquiry_id = e.id AND f.done = 0) AS next_followup
  FROM enquiries e
  JOIN customers c ON c.id = e.customer_id
  LEFT JOIN products p ON p.id = e.product_id
  LEFT JOIN users u ON u.id = e.assigned_to`;

function enquiryWhere(f: EnquiryFilter, withStatus = true): { where: string; params: SqlValue[] } {
  const clauses: string[] = [];
  const params: SqlValue[] = [];
  if (withStatus && f.status && isEnquiryStatus(f.status)) {
    clauses.push("e.status = ?");
    params.push(f.status);
  }
  if (f.assignedTo) {
    clauses.push("e.assigned_to = ?");
    params.push(f.assignedTo);
  }
  if (f.source) {
    clauses.push("e.source = ?");
    params.push(f.source);
  }
  if (f.customerId) {
    clauses.push("e.customer_id = ?");
    params.push(f.customerId);
  }
  const q = f.q?.trim();
  if (q) {
    const like = `%${likeEscape(q)}%`;
    clauses.push(`(c.name LIKE ? ESCAPE '\\' OR p.name LIKE ? ESCAPE '\\' OR ${PHONE_SQL("c.phone")} LIKE ? ESCAPE '\\')`);
    params.push(like, like, `%${likeEscape(normalizePhone(q))}%`);
  }
  return { where: clauses.length ? "WHERE " + clauses.join(" AND ") : "", params };
}

export function listEnquiries(db: DB, f: EnquiryFilter = {}, limit = 100, offset = 0): EnquiryRow[] {
  const { where, params } = enquiryWhere(f);
  return all<EnquiryRow>(db, `${ENQUIRY_SELECT} ${where} ORDER BY e.created_at DESC, e.id DESC LIMIT ? OFFSET ?`, ...params, limit, offset);
}

/** Counts per status for the pipeline chips (ignores the status filter itself). */
export function countEnquiriesByStatus(db: DB, f: EnquiryFilter = {}): Record<EnquiryStatus, number> {
  const { where, params } = enquiryWhere(f, false);
  const rows = all<{ status: EnquiryStatus; n: number }>(
    db,
    `SELECT e.status AS status, COUNT(*) AS n FROM enquiries e JOIN customers c ON c.id = e.customer_id
     LEFT JOIN products p ON p.id = e.product_id ${where} GROUP BY e.status`,
    ...params,
  );
  const out: Record<EnquiryStatus, number> = { new: 0, contacted: 0, quoted: 0, won: 0, lost: 0 };
  for (const r of rows) out[r.status] = r.n;
  return out;
}

export function getEnquiry(db: DB, id: number): EnquiryRow | undefined {
  return get<EnquiryRow>(db, `${ENQUIRY_SELECT} WHERE e.id = ?`, id);
}

export function getAssignableUsers(db: DB): { id: number; name: string; role: string }[] {
  return all<{ id: number; name: string; role: string }>(
    db,
    "SELECT id, name, role FROM users WHERE active = 1 AND role IN ('admin','manager','sales') ORDER BY name",
  );
}

export function getProductOptions(db: DB): { id: number; name: string; sku: string }[] {
  return all<{ id: number; name: string; sku: string }>(
    db,
    `SELECT p.id, p.name, p.sku FROM products p JOIN categories c ON c.id = p.category_id
     WHERE p.active = 1 AND c.kind = 'machine' ORDER BY c.name, p.name`,
  );
}

export type EnquiryInput = {
  customer_id: number;
  product_id: number | null;
  source: string | null;
  budget: number | null;
  assigned_to: number | null;
  notes: string | null;
};

function assertRefs(db: DB, input: { product_id: number | null; assigned_to: number | null }) {
  if (input.product_id !== null && !get(db, "SELECT 1 AS x FROM products WHERE id = ?", input.product_id)) {
    throw new UserError("Selected product not found.", { product_id: "Not found" });
  }
  if (input.assigned_to !== null && !get(db, "SELECT 1 AS x FROM users WHERE id = ? AND active = 1", input.assigned_to)) {
    throw new UserError("Selected staff member not found.", { assigned_to: "Not found" });
  }
}

export function createEnquiry(db: DB, input: EnquiryInput): number {
  if (!getCustomerById(db, input.customer_id)) throw new UserError("Customer not found.", { customer_id: "Not found" });
  assertRefs(db, input);
  return run(
    db,
    "INSERT INTO enquiries(customer_id, product_id, source, status, budget, assigned_to, notes) VALUES(?,?,?,'new',?,?,?)",
    input.customer_id, input.product_id, input.source, input.budget, input.assigned_to, input.notes,
  ).lastInsertRowid;
}

export function updateEnquiry(db: DB, id: number, input: Omit<EnquiryInput, "customer_id" | "notes">): void {
  if (!getEnquiry(db, id)) throw new UserError("Enquiry not found.");
  assertRefs(db, input);
  run(db, "UPDATE enquiries SET product_id=?, source=?, budget=?, assigned_to=? WHERE id = ?", input.product_id, input.source, input.budget, input.assigned_to, id);
}

function writeAudit(db: DB, userId: number | null, action: string, entityId: number, detail: unknown) {
  const u = userId ? get<{ name: string }>(db, "SELECT name FROM users WHERE id = ?", userId) : undefined;
  run(
    db,
    "INSERT INTO audit_log(user_id, user_name, action, entity, entity_id, detail) VALUES(?,?,?,?,?,?)",
    userId, u?.name ?? null, action, "enquiry", String(entityId), JSON.stringify(detail),
  );
}

/**
 * Set an enquiry's pipeline status (new/contacted/quoted/won/lost). Other modules call this, e.g. the sales module sets
 * "quoted" when a quotation is raised and "won" when an invoice is issued. With { onlyForward: true } a status that would
 * move a quoted/won/lost enquiry backwards (e.g. quoting an already-won enquiry) is ignored.
 * Writes an audit row unless opts.audit is false (use that when your own action already audits). Returns whether the row changed. Throws UserError for an unknown enquiry or status.
 */
export function markEnquiryStatus(
  db: DB,
  id: number,
  status: EnquiryStatus,
  userId: number | null,
  opts: { onlyForward?: boolean; audit?: boolean } = {},
): { changed: boolean; previous: EnquiryStatus } {
  if (!isEnquiryStatus(status)) throw new UserError("Unknown enquiry status.");
  const cur = get<{ status: EnquiryStatus }>(db, "SELECT status FROM enquiries WHERE id = ?", id);
  if (!cur) throw new UserError("Enquiry not found.");
  if (cur.status === status) return { changed: false, previous: cur.status };
  if (opts.onlyForward && ENQUIRY_STATUS_RANK[status] <= ENQUIRY_STATUS_RANK[cur.status]) return { changed: false, previous: cur.status };
  run(db, "UPDATE enquiries SET status = ? WHERE id = ?", status, id);
  if (opts.audit !== false) writeAudit(db, userId, "enquiry.status", id, { from: cur.status, to: status });
  return { changed: true, previous: cur.status };
}

/** Append a dated, signed note to an enquiry's notes log. */
export function appendEnquiryNote(db: DB, id: number, text: string, userName: string, now: Date = new Date()): void {
  const cur = get<{ notes: string | null }>(db, "SELECT notes FROM enquiries WHERE id = ?", id);
  if (!cur) throw new UserError("Enquiry not found.");
  const stamp = now.toISOString().slice(0, 16).replace("T", " ");
  const entry = `[${stamp} | ${userName}] ${text.trim()}`;
  run(db, "UPDATE enquiries SET notes = ? WHERE id = ?", cur.notes ? `${cur.notes}\n\n${entry}` : entry, id);
}

/* ------------------------------------------------------------------ follow-ups */

export type FollowupRow = {
  id: number;
  enquiry_id: number;
  due_date: string;
  note: string | null;
  done: number;
  user_id: number | null;
  user_name: string | null;
  customer_id: number;
  customer_name: string;
  customer_phone: string;
  product_name: string | null;
  enquiry_status: EnquiryStatus;
  assigned_to: number | null;
};

const FOLLOWUP_SELECT = `SELECT f.id, f.enquiry_id, f.due_date, f.note, f.done, f.user_id, fu.name AS user_name,
    e.customer_id, c.name AS customer_name, c.phone AS customer_phone, p.name AS product_name, e.status AS enquiry_status, e.assigned_to
  FROM followups f
  JOIN enquiries e ON e.id = f.enquiry_id
  JOIN customers c ON c.id = e.customer_id
  LEFT JOIN products p ON p.id = e.product_id
  LEFT JOIN users fu ON fu.id = f.user_id`;

export function listFollowupsForEnquiry(db: DB, enquiryId: number): FollowupRow[] {
  return all<FollowupRow>(db, `${FOLLOWUP_SELECT} WHERE f.enquiry_id = ? ORDER BY f.done, f.due_date, f.id`, enquiryId);
}

export type FollowupBuckets = { overdue: FollowupRow[]; today: FollowupRow[]; upcoming: FollowupRow[] };

/** Open follow-ups on still-open enquiries, split relative to `today` (YYYY-MM-DD). `userId` limits to that user's work. */
export function listOpenFollowups(db: DB, today: string, userId?: number): FollowupBuckets {
  const mine = userId ? "AND (e.assigned_to = ? OR f.user_id = ?)" : "";
  const params: SqlValue[] = userId ? [userId, userId] : [];
  const rows = all<FollowupRow>(
    db,
    `${FOLLOWUP_SELECT} WHERE f.done = 0 AND e.status NOT IN ('won','lost') ${mine} ORDER BY f.due_date, f.id`,
    ...params,
  );
  return {
    overdue: rows.filter((r) => r.due_date < today),
    today: rows.filter((r) => r.due_date === today),
    upcoming: rows.filter((r) => r.due_date > today),
  };
}

export function listRecentDoneFollowups(db: DB, limit = 10, userId?: number): FollowupRow[] {
  const mine = userId ? "AND (e.assigned_to = ? OR f.user_id = ?)" : "";
  const params: SqlValue[] = userId ? [userId, userId] : [];
  return all<FollowupRow>(db, `${FOLLOWUP_SELECT} WHERE f.done = 1 ${mine} ORDER BY f.due_date DESC, f.id DESC LIMIT ?`, ...params, limit);
}

export function addFollowup(db: DB, enquiryId: number, dueDate: string, note: string | null, userId: number | null): number {
  if (!get(db, "SELECT 1 AS x FROM enquiries WHERE id = ?", enquiryId)) throw new UserError("Enquiry not found.");
  return run(db, "INSERT INTO followups(enquiry_id, due_date, note, done, user_id) VALUES(?,?,?,0,?)", enquiryId, dueDate, note, userId).lastInsertRowid;
}

/** Mark a follow-up done (or reopen with done=false). Returns its enquiry id. */
export function setFollowupDone(db: DB, id: number, done: boolean): number {
  const f = get<{ enquiry_id: number }>(db, "SELECT enquiry_id FROM followups WHERE id = ?", id);
  if (!f) throw new UserError("Follow-up not found.");
  run(db, "UPDATE followups SET done = ? WHERE id = ?", done ? 1 : 0, id);
  return f.enquiry_id;
}

export function deleteFollowup(db: DB, id: number): number {
  const f = get<{ enquiry_id: number }>(db, "SELECT enquiry_id FROM followups WHERE id = ?", id);
  if (!f) throw new UserError("Follow-up not found.");
  run(db, "DELETE FROM followups WHERE id = ?", id);
  return f.enquiry_id;
}
