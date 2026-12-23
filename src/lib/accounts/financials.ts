import { all, type DB } from "@/lib/db";
import { todayISO } from "@/lib/dates";

export type MonthlyFinancial = {
  /** YYYY-MM */
  month: string;
  /** GST-inclusive invoice totals, cancelled invoices excluded (parts revenue is a subset of this) */
  sales: number;
  /** invoices.taxable (GST-exclusive) for the same invoices; this is what profit is computed from */
  salesExGst: number;
  /** received purchase orders, by PO date */
  purchaseCost: number;
  /** service_jobs.total for completed/delivered jobs, by completion month */
  serviceRevenue: number;
  /** invoice lines (GST-inclusive) whose product category is a spare part */
  partsRevenue: number;
  expenses: number;
};

function monthsBack(n: number, today = todayISO()): string[] {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7)) - 1;
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(y, m - i, 1));
    out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  return out;
}

/** One row per calendar month (zero-filled), oldest first; the last row is the current month. Defaults to the last 24 months. */
export function monthlyFinancials(db: DB, opts: { months?: number } = {}): MonthlyFinancial[] {
  const months = monthsBack(Math.min(Math.max(opts.months ?? 24, 1), 120));
  const first = `${months[0]}-01`;
  const rows = new Map<string, MonthlyFinancial>(
    months.map((month) => [month, { month, sales: 0, salesExGst: 0, purchaseCost: 0, serviceRevenue: 0, partsRevenue: 0, expenses: 0 }]),
  );
  const fill = (sql: string, field: keyof Omit<MonthlyFinancial, "month">) => {
    for (const r of all<{ m: string; v: number }>(db, sql, first)) {
      const row = rows.get(r.m);
      if (row) row[field] = r.v;
    }
  };
  fill(
    "SELECT substr(date, 1, 7) AS m, SUM(total) AS v FROM invoices WHERE status <> 'cancelled' AND date >= ? GROUP BY m",
    "sales",
  );
  fill(
    "SELECT substr(date, 1, 7) AS m, SUM(taxable) AS v FROM invoices WHERE status <> 'cancelled' AND date >= ? GROUP BY m",
    "salesExGst",
  );
  fill(
    "SELECT substr(date, 1, 7) AS m, SUM(total) AS v FROM purchase_orders WHERE status = 'received' AND date >= ? GROUP BY m",
    "purchaseCost",
  );
  fill(
    `SELECT strftime('%Y-%m', COALESCE(completed_at, delivered_at, opened_at), 'localtime') AS m, SUM(total) AS v FROM service_jobs
      WHERE status IN ('completed','delivered') AND date(COALESCE(completed_at, delivered_at, opened_at), 'localtime') >= ? GROUP BY m`,
    "serviceRevenue",
  );
  fill(
    `SELECT substr(i.date, 1, 7) AS m, SUM(ii.total) AS v
       FROM invoice_items ii JOIN invoices i ON i.id = ii.invoice_id
       JOIN products p ON p.id = ii.product_id JOIN categories c ON c.id = p.category_id
      WHERE i.status <> 'cancelled' AND c.kind = 'part' AND i.date >= ? GROUP BY m`,
    "partsRevenue",
  );
  fill("SELECT substr(date, 1, 7) AS m, SUM(amount) AS v FROM expenses WHERE date >= ? GROUP BY m", "expenses");
  return months.map((m) => rows.get(m)!);
}
