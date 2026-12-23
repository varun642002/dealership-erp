import "server-only";
import { all, get, type DB } from "@/lib/db";
import { addDays, localDateOf, todayISO } from "@/lib/dates";
import { JOB_STATUSES, SERVICE_INTERVAL_DAYS, WARRANTY_EXPIRING_DAYS, type JobStatus, type JobType } from "./constants";
import { findActiveWarranty, type JobRow, type WarrantyRow } from "./jobs";

export type JobFilters = {
  q?: string;
  status?: JobStatus | "";
  technicianId?: number | null;
  /** YYYY-MM-DD, applied to the date the job was opened */
  from?: string;
  to?: string;
  limit?: number;
};

export type JobListRow = {
  id: number;
  job_no: string;
  status: JobStatus;
  type: JobType;
  complaint: string;
  opened_at: string;
  completed_at: string | null;
  total: number;
  customer_id: number;
  customer_name: string;
  customer_phone: string;
  machine: string | null;
  technician_id: number | null;
  technician_name: string | null;
};

const MACHINE_SQL = "COALESCE(p.name || ' (' || mu.chassis_no || ')', j.registration_no)";

const JOB_FROM = `FROM service_jobs j
  JOIN customers c ON c.id = j.customer_id
  LEFT JOIN machine_units mu ON mu.id = j.machine_unit_id
  LEFT JOIN products p ON p.id = mu.product_id
  LEFT JOIN users t ON t.id = j.technician_id`;

function jobWhere(f: JobFilters, withStatus: boolean): { sql: string; params: (string | number)[] } {
  const where: string[] = [];
  const params: (string | number)[] = [];
  const q = f.q?.trim();
  if (q) {
    const like = `%${q}%`;
    where.push(
      "(j.job_no LIKE ? OR c.name LIKE ? OR c.phone LIKE ? OR j.complaint LIKE ? OR j.registration_no LIKE ? OR mu.chassis_no LIKE ? OR p.name LIKE ?)",
    );
    params.push(like, like, like, like, like, like, like);
  }
  if (withStatus && f.status) {
    where.push("j.status = ?");
    params.push(f.status);
  }
  if (f.technicianId) {
    where.push("j.technician_id = ?");
    params.push(f.technicianId);
  }
  if (f.from) {
    where.push("date(j.opened_at, 'localtime') >= ?");
    params.push(f.from);
  }
  if (f.to) {
    where.push("date(j.opened_at, 'localtime') <= ?");
    params.push(f.to);
  }
  return { sql: where.length ? `WHERE ${where.join(" AND ")}` : "", params };
}

export function listJobs(db: DB, f: JobFilters = {}): JobListRow[] {
  const { sql, params } = jobWhere(f, true);
  return all<JobListRow>(
    db,
    `SELECT j.id, j.job_no, j.status, j.type, j.complaint, j.opened_at, j.completed_at, j.total, j.customer_id,
            c.name AS customer_name, c.phone AS customer_phone, ${MACHINE_SQL} AS machine,
            j.technician_id, t.name AS technician_name
       ${JOB_FROM} ${sql}
      ORDER BY j.opened_at DESC, j.id DESC LIMIT ${Math.max(1, Math.min(f.limit ?? 200, 1000))}`,
    ...params,
  );
}

/** Counts per status for the current filters, ignoring the status filter itself. */
export function jobStatusCounts(db: DB, f: JobFilters = {}): Record<JobStatus, number> & { all: number } {
  const { sql, params } = jobWhere(f, false);
  const rows = all<{ status: JobStatus; n: number }>(db, `SELECT j.status, COUNT(*) AS n ${JOB_FROM} ${sql} GROUP BY j.status`, ...params);
  const out = { all: 0 } as Record<JobStatus, number> & { all: number };
  for (const s of JOB_STATUSES) out[s] = 0;
  for (const r of rows) {
    out[r.status] = r.n;
    out.all += r.n;
  }
  return out;
}

export function listTechnicians(db: DB, includeId?: number | null): { id: number; name: string }[] {
  return all<{ id: number; name: string }>(
    db,
    "SELECT id, name FROM users WHERE role = 'service' AND (active = 1 OR id = ?) ORDER BY name",
    includeId ?? 0,
  );
}

export function searchCustomers(db: DB, q: string, limit = 15) {
  const term = q.trim();
  const like = `%${term}%`;
  return all<{ id: number; name: string; phone: string; village: string | null; district: string | null }>(
    db,
    term
      ? "SELECT id, name, phone, village, district FROM customers WHERE name LIKE ? OR phone LIKE ? OR village LIKE ? ORDER BY name LIMIT ?"
      : "SELECT id, name, phone, village, district FROM customers ORDER BY id DESC LIMIT ?",
    ...(term ? [like, like, like, limit] : [limit]),
  );
}

export function listSpareParts(db: DB) {
  return all<{ id: number; sku: string; name: string; stock_qty: number; base_price: number }>(
    db,
    `SELECT p.id, p.sku, p.name, p.stock_qty, p.base_price
       FROM products p JOIN categories c ON c.id = p.category_id
      WHERE c.kind = 'part' AND p.active = 1 ORDER BY p.name`,
  );
}

export type JobPart = { id: number; product_id: number; sku: string; name: string; qty: number; price: number };
export type TimelineEvent = { id: number; action: string; at: string; user_name: string | null; detail: Record<string, unknown> | null };

export type JobDetail = {
  job: JobRow;
  customer: { id: number; name: string; phone: string; village: string | null; district: string | null; state: string | null; gstin: string | null };
  machine: { id: number; product_name: string; chassis_no: string; engine_no: string | null; serial_no: string | null } | null;
  technician: { id: number; name: string } | null;
  parts: JobPart[];
  partsTotal: number;
  warranty: WarrantyRow | null;
  /** latest time each status was entered */
  reached: Partial<Record<JobStatus, string>>;
  events: TimelineEvent[];
};

export function getJobDetail(db: DB, id: number): JobDetail | null {
  const job = get<JobRow>(db, "SELECT * FROM service_jobs WHERE id = ?", id);
  if (!job) return null;
  const customer = get<JobDetail["customer"]>(
    db,
    "SELECT id, name, phone, village, district, state, gstin FROM customers WHERE id = ?",
    job.customer_id,
  )!;
  const machine = job.machine_unit_id
    ? (get<NonNullable<JobDetail["machine"]>>(
        db,
        `SELECT mu.id, p.name AS product_name, mu.chassis_no, mu.engine_no, mu.serial_no
           FROM machine_units mu JOIN products p ON p.id = mu.product_id WHERE mu.id = ?`,
        job.machine_unit_id,
      ) ?? null)
    : null;
  const technician = job.technician_id ? (get<{ id: number; name: string }>(db, "SELECT id, name FROM users WHERE id = ?", job.technician_id) ?? null) : null;
  const parts = all<JobPart>(
    db,
    `SELECT sp.id, sp.product_id, p.sku, p.name, sp.qty, sp.price
       FROM service_parts sp JOIN products p ON p.id = sp.product_id WHERE sp.job_id = ? ORDER BY sp.id`,
    id,
  );
  const partsTotal = parts.reduce((s, p) => s + p.qty * p.price, 0);
  const warranty = findActiveWarranty(db, job.machine_unit_id, localDateOf(job.opened_at)) ?? null;

  const events = all<{ id: number; action: string; at: string; user_name: string | null; detail: string | null }>(
    db,
    "SELECT id, action, at, user_name, detail FROM audit_log WHERE entity = 'service_job' AND entity_id = ? ORDER BY at, id",
    String(id),
  ).map((e) => {
    let detail: Record<string, unknown> | null = null;
    try {
      detail = e.detail ? (JSON.parse(e.detail) as Record<string, unknown>) : null;
    } catch {
      detail = null;
    }
    return { ...e, detail };
  });
  const reached: Partial<Record<JobStatus, string>> = { received: job.opened_at };
  for (const e of events) {
    const to = e.action === "service.status" ? e.detail?.to : undefined;
    if (typeof to === "string" && (JOB_STATUSES as readonly string[]).includes(to)) reached[to as JobStatus] = e.at;
  }
  if (job.completed_at && !reached.completed) reached.completed = job.completed_at;
  if (job.delivered_at && !reached.delivered) reached.delivered = job.delivered_at;

  return { job, customer, machine, technician, parts, partsTotal, warranty, reached, events };
}

// Warranty register --------------------------------------------------------
export type WarrantyState = "active" | "expiring" | "expired";

export type WarrantyListRow = {
  id: number;
  machine_unit_id: number;
  chassis_no: string;
  product_name: string;
  customer_id: number | null;
  customer_name: string | null;
  customer_phone: string | null;
  invoice_no: string | null;
  start: string;
  end: string;
  state: WarrantyState;
  days_left: number;
};

export function warrantyState(end: string, today: string = todayISO()): WarrantyState {
  if (end < today) return "expired";
  if (end <= addDays(today, WARRANTY_EXPIRING_DAYS)) return "expiring";
  return "active";
}

function daysBetween(a: string, b: string): number {
  return Math.round((new Date(b + "T00:00:00").getTime() - new Date(a + "T00:00:00").getTime()) / 86400000);
}

export function listWarranties(db: DB, f: { q?: string; state?: WarrantyState | "" } = {}, today: string = todayISO()): WarrantyListRow[] {
  const where: string[] = [];
  const params: (string | number)[] = [];
  const q = f.q?.trim();
  if (q) {
    const like = `%${q}%`;
    where.push("(mu.chassis_no LIKE ? OR mu.engine_no LIKE ? OR p.name LIKE ? OR c.name LIKE ? OR c.phone LIKE ? OR i.no LIKE ?)");
    params.push(like, like, like, like, like, like);
  }
  if (f.state === "expired") {
    where.push("w.end < ?");
    params.push(today);
  } else if (f.state === "expiring") {
    where.push("w.end >= ? AND w.end <= ?");
    params.push(today, addDays(today, WARRANTY_EXPIRING_DAYS));
  } else if (f.state === "active") {
    where.push("w.end > ?");
    params.push(addDays(today, WARRANTY_EXPIRING_DAYS));
  }
  const rows = all<Omit<WarrantyListRow, "state" | "days_left">>(
    db,
    `SELECT w.id, w.machine_unit_id, mu.chassis_no, p.name AS product_name, c.id AS customer_id, c.name AS customer_name,
            c.phone AS customer_phone, i.no AS invoice_no, w.start, w.end
       FROM warranties w
       JOIN machine_units mu ON mu.id = w.machine_unit_id
       JOIN products p ON p.id = mu.product_id
       LEFT JOIN invoices i ON i.id = w.invoice_id
       LEFT JOIN customers c ON c.id = i.customer_id
       ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
      ORDER BY w.end ASC, w.id LIMIT 500`,
    ...params,
  );
  return rows.map((r) => ({ ...r, state: warrantyState(r.end, today), days_left: daysBetween(today, r.end) }));
}

export function warrantyCounts(db: DB, today: string = todayISO()): Record<WarrantyState | "all", number> {
  const out = { all: 0, active: 0, expiring: 0, expired: 0 };
  for (const w of all<{ end: string }>(db, "SELECT end FROM warranties")) {
    out.all += 1;
    out[warrantyState(w.end, today)] += 1;
  }
  return out;
}

// Periodic service due -----------------------------------------------------
export type DueRow = {
  machine_unit_id: number;
  chassis_no: string;
  product_name: string;
  customer_id: number;
  customer_name: string;
  customer_phone: string;
  village: string | null;
  last_date: string;
  last_kind: "delivery" | "service";
  due_date: string;
  days_overdue: number;
};

/**
 * Machines due for periodic service: SERVICE_INTERVAL_DAYS (6 months) after the later of the sale/delivery date and the
 * last completed service job. Machines with an open job card are skipped.
 */
export function listServiceDue(db: DB, f: { q?: string; scope?: "overdue" | "soon" | "all" } = {}, today: string = todayISO()): DueRow[] {
  const rows = all<{
    machine_unit_id: number;
    chassis_no: string;
    product_name: string;
    customer_id: number;
    customer_name: string;
    customer_phone: string;
    village: string | null;
    sold_date: string;
    last_service: string | null;
  }>(
    db,
    `SELECT mu.id AS machine_unit_id, mu.chassis_no, p.name AS product_name, c.id AS customer_id, c.name AS customer_name,
            c.phone AS customer_phone, c.village,
            MAX(COALESCE(i.delivery_date, i.date)) AS sold_date,
            (SELECT MAX(date(COALESCE(j.completed_at, j.opened_at), 'localtime')) FROM service_jobs j
              WHERE j.machine_unit_id = mu.id AND j.status IN ('completed','delivered')) AS last_service
       FROM invoice_items ii
       JOIN invoices i ON i.id = ii.invoice_id AND i.status <> 'cancelled'
       JOIN customers c ON c.id = i.customer_id
       JOIN machine_units mu ON mu.id = ii.machine_unit_id
       JOIN products p ON p.id = mu.product_id
      WHERE NOT EXISTS (SELECT 1 FROM service_jobs o WHERE o.machine_unit_id = mu.id AND o.status NOT IN ('completed','delivered'))
        AND mu.status IN ('sold','in_service')
        AND NOT EXISTS (SELECT 1 FROM invoice_items lx JOIN invoices li ON li.id = lx.invoice_id
                         WHERE lx.machine_unit_id = ii.machine_unit_id AND lx.id > ii.id AND li.status <> 'cancelled')
      GROUP BY mu.id`,
  );
  const q = f.q?.trim().toLowerCase();
  const scope = f.scope ?? "overdue";
  const horizon = addDays(today, WARRANTY_EXPIRING_DAYS);
  const out: DueRow[] = [];
  for (const r of rows) {
    const fromService = r.last_service && r.last_service > r.sold_date;
    const last = fromService ? r.last_service! : r.sold_date;
    const due = addDays(last, SERVICE_INTERVAL_DAYS);
    if (scope === "overdue" && due > today) continue;
    if (scope === "soon" && (due <= today || due > horizon)) continue;
    if (q && !`${r.customer_name} ${r.customer_phone} ${r.chassis_no} ${r.product_name}`.toLowerCase().includes(q)) continue;
    out.push({
      machine_unit_id: r.machine_unit_id,
      chassis_no: r.chassis_no,
      product_name: r.product_name,
      customer_id: r.customer_id,
      customer_name: r.customer_name,
      customer_phone: r.customer_phone,
      village: r.village,
      last_date: last,
      last_kind: fromService ? "service" : "delivery",
      due_date: due,
      days_overdue: daysBetween(due, today),
    });
  }
  return out.sort((a, b) => a.due_date.localeCompare(b.due_date));
}
