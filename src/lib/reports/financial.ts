import "server-only";
import { monthlyFinancials, type MonthlyFinancial } from "@/lib/accounts/financials";
import type { DB } from "@/lib/db";
import { todayISO } from "@/lib/dates";
import type { DateRange } from "@/lib/dashboard/range";

/** Profit used everywhere: sales excl. GST - purchase cost - expenses (GST collected is not income; service revenue is shown separately). */
export function profitOf(r: { salesExGst: number; purchaseCost: number; expenses: number }): number {
  return r.salesExGst - r.purchaseCost - r.expenses;
}

export type FinancialTotals = Omit<MonthlyFinancial, "month"> & { profit: number };

export function sumFinancials(rows: MonthlyFinancial[]): FinancialTotals {
  const t = { sales: 0, salesExGst: 0, purchaseCost: 0, serviceRevenue: 0, partsRevenue: 0, expenses: 0 };
  for (const r of rows) {
    t.sales += r.sales;
    t.salesExGst += r.salesExGst;
    t.purchaseCost += r.purchaseCost;
    t.serviceRevenue += r.serviceRevenue;
    t.partsRevenue += r.partsRevenue;
    t.expenses += r.expenses;
  }
  return { ...t, profit: profitOf(t) };
}

/** Whole calendar months covering the range (monthly P&L cannot split a month). */
export function financialsForRange(db: DB, r: DateRange): MonthlyFinancial[] {
  const today = todayISO();
  const back = (Number(today.slice(0, 4)) - Number(r.from.slice(0, 4))) * 12 + Number(today.slice(5, 7)) - Number(r.from.slice(5, 7)) + 1;
  const rows = monthlyFinancials(db, { months: Math.min(Math.max(back, 1), 120) });
  const a = r.from.slice(0, 7);
  const b = r.to.slice(0, 7);
  return rows.filter((x) => x.month >= a && x.month <= b);
}

export function cashByMode(entries: { mode: string; inflow: number; outflow: number }[]) {
  const m = new Map<string, { mode: string; inflow: number; outflow: number }>();
  for (const e of entries) {
    const row = m.get(e.mode) ?? { mode: e.mode, inflow: 0, outflow: 0 };
    row.inflow += e.inflow;
    row.outflow += e.outflow;
    m.set(e.mode, row);
  }
  return [...m.values()].sort((a, b) => a.mode.localeCompare(b.mode));
}
