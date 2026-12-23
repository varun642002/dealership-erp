import "server-only";
import { all, get, type DB } from "@/lib/db";

/** Jobs not yet completed (received, inspection, in progress, waiting for parts). */
export function getOpenJobsCount(db: DB): number {
  return get<{ n: number }>(db, "SELECT COUNT(*) AS n FROM service_jobs WHERE status NOT IN ('completed','delivered')")!.n;
}

export type TechnicianWorkload = { technicianId: number; name: string; open: number; completed: number };

/** Every active service technician (even with no jobs) with open and completed (completed + delivered) job counts. */
export function getTechnicianWorkload(db: DB): TechnicianWorkload[] {
  return all<{ technician_id: number; name: string; open: number; completed: number }>(
    db,
    `SELECT u.id AS technician_id, u.name,
            COALESCE(SUM(CASE WHEN j.status NOT IN ('completed','delivered') THEN 1 ELSE 0 END), 0) AS open,
            COALESCE(SUM(CASE WHEN j.status IN ('completed','delivered') THEN 1 ELSE 0 END), 0) AS completed
       FROM users u LEFT JOIN service_jobs j ON j.technician_id = u.id
      WHERE u.role = 'service' AND u.active = 1
      GROUP BY u.id ORDER BY open DESC, u.name`,
  ).map((r) => ({ technicianId: r.technician_id, name: r.name, open: r.open, completed: r.completed }));
}

export type ServiceRevenueMonth = { month: string; labour: number; parts: number; total: number };

function monthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/**
 * Billed service revenue (paise, GST-inclusive selling prices) of completed/delivered jobs per month of completion,
 * for the last `months` calendar months, oldest first. Months without jobs are included as zeros.
 */
export function getServiceRevenueByMonth(db: DB, months = 12): ServiceRevenueMonth[] {
  const now = new Date();
  const keys: string[] = [];
  for (let i = months - 1; i >= 0; i--) keys.push(monthKey(new Date(now.getFullYear(), now.getMonth() - i, 1)));
  const rows = all<{ month: string; labour: number; parts: number }>(
    db,
    `SELECT strftime('%Y-%m', COALESCE(j.completed_at, j.opened_at), 'localtime') AS month,
            SUM(j.labour) AS labour,
            SUM(COALESCE((SELECT SUM(sp.qty * sp.price) FROM service_parts sp WHERE sp.job_id = j.id), 0)) AS parts
       FROM service_jobs j
      WHERE j.status IN ('completed','delivered') AND strftime('%Y-%m', COALESCE(j.completed_at, j.opened_at), 'localtime') >= ?
      GROUP BY month`,
    keys[0],
  );
  const byMonth = new Map(rows.map((r) => [r.month, r]));
  return keys.map((month) => {
    const r = byMonth.get(month);
    const labour = r?.labour ?? 0;
    const parts = r?.parts ?? 0;
    return { month, labour, parts, total: labour + parts };
  });
}

export type PartConsumption = { productId: number; name: string; qty: number; value: number };

/**
 * Spare parts used on job cards opened between `from` and `to` (inclusive, YYYY-MM-DD; both optional), biggest first.
 * `value` = qty x current selling price (paise), so warranty-covered parts (billed at 0) are still valued.
 */
export function getPartsConsumption(db: DB, range: { from?: string; to?: string } = {}): PartConsumption[] {
  const where: string[] = [];
  const params: string[] = [];
  if (range.from) {
    where.push("date(j.opened_at, 'localtime') >= ?");
    params.push(range.from);
  }
  if (range.to) {
    where.push("date(j.opened_at, 'localtime') <= ?");
    params.push(range.to);
  }
  return all<{ product_id: number; name: string; qty: number; value: number }>(
    db,
    `SELECT p.id AS product_id, p.name, SUM(sp.qty) AS qty, SUM(sp.qty * p.base_price) AS value
       FROM service_parts sp
       JOIN service_jobs j ON j.id = sp.job_id
       JOIN products p ON p.id = sp.product_id
       ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
      GROUP BY p.id ORDER BY qty DESC, p.name`,
    ...params,
  ).map((r) => ({ productId: r.product_id, name: r.name, qty: r.qty, value: r.value }));
}
