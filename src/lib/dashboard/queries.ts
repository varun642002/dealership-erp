import "server-only";
import { all, get, type DB } from "@/lib/db";
import { todayISO } from "@/lib/dates";
import { NOT_OK_SQL } from "@/lib/inventory/status";
import { monthStartBack } from "./range";

export type MonthSales = { month: string; revenue: number; invoices: number };

/** Sales (GST-inclusive invoice totals, cancelled excluded) for this and last month. */
export function salesThisAndLastMonth(db: DB, today = todayISO()): { current: MonthSales; previous: MonthSales } {
  const cur = today.slice(0, 7);
  const prev = monthStartBack(today, 1).slice(0, 7);
  const rows = all<{ m: string; revenue: number; n: number }>(
    db,
    `SELECT substr(date, 1, 7) AS m, COALESCE(SUM(total), 0) AS revenue, COUNT(*) AS n FROM invoices
      WHERE status <> 'cancelled' AND substr(date, 1, 7) IN (?, ?) GROUP BY m`,
    cur,
    prev,
  );
  const pick = (m: string): MonthSales => {
    const r = rows.find((x) => x.m === m);
    return { month: m, revenue: r?.revenue ?? 0, invoices: r?.n ?? 0 };
  };
  return { current: pick(cur), previous: pick(prev) };
}

export function openEnquiryStats(db: DB, today = todayISO()): { open: number; followupsDue: number } {
  const open = get<{ n: number }>(db, "SELECT COUNT(*) AS n FROM enquiries WHERE status NOT IN ('won','lost')")!.n;
  const due = get<{ n: number }>(db, "SELECT COUNT(*) AS n FROM followups WHERE done = 0 AND due_date <= ?", today)!.n;
  return { open, followupsDue: due };
}

export function machinesInStock(db: DB): number {
  return get<{ n: number }>(db, "SELECT COUNT(*) AS n FROM machine_units WHERE status = 'in_stock'")!.n;
}

export function lowStockCount(db: DB): number {
  return get<{ n: number }>(db, `SELECT COUNT(*) AS n FROM products p WHERE p.active = 1 AND ${NOT_OK_SQL}`)!.n;
}

/** Jobs completed or delivered in the current calendar month, by completion date. */
export function jobsCompletedThisMonth(db: DB, today = todayISO()): number {
  return get<{ n: number }>(
    db,
    `SELECT COUNT(*) AS n FROM service_jobs
      WHERE status IN ('completed','delivered') AND strftime('%Y-%m', COALESCE(completed_at, delivered_at, opened_at), 'localtime') = ?`,
    today.slice(0, 7),
  )!.n;
}

export function openJobsByStatus(db: DB): { status: string; n: number }[] {
  return all<{ status: string; n: number }>(
    db,
    "SELECT status, COUNT(*) AS n FROM service_jobs WHERE status NOT IN ('completed','delivered') GROUP BY status",
  );
}

/** Lets React flush the Suspense fallbacks before a section does its (synchronous) database work. */
export function yieldNow(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}
