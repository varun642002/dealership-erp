/**
 * Sales-history extraction for forecasting: units sold per calendar month, built from invoices + invoice_items.
 * Cancelled invoices are excluded; sales returns are netted out (in the original invoice's month). Takes the DB handle as a parameter (no server-only import) so it can be
 * exercised against a scratch database in tests.
 */
import type { DB } from "@/lib/db";
import {
  MONTH_NAMES, SEASON_MONTHS, addMonths, lastCompleteMonth, monthRange, parseMonth, seasonOf, todayString, type Season,
} from "./months.ts";

export type ScopeType = "category" | "product";

export type Scope = {
  scope: ScopeType;
  id: number;
  /** only invoices whose district equals this */
  region?: string | null;
  /** only customers whose farmer_type equals this */
  segment?: string | null;
};

export type SeriesOptions = {
  /** "today" (YYYY-MM-DD). The series ends at the last COMPLETE month before it (2026-12-22 -> 2026-11). */
  asOf?: string;
  /** explicit last month (YYYY-MM); overrides asOf */
  endMonth?: string;
};

export type MonthlySeries = {
  months: string[];
  values: number[];
  /** first month with any sale for this scope (series is zero-filled from here to endMonth) */
  startMonth: string | null;
  endMonth: string;
};

function rows<T>(db: DB, sql: string, ...params: (string | number)[]): T[] {
  return db.prepare(sql).all(...params).map((r) => ({ ...r })) as T[];
}

function scopeFilter(s: Scope): { where: string; params: (string | number)[] } {
  const where = ["i.status <> 'cancelled'", s.scope === "category" ? "p.category_id = ?" : "p.id = ?"];
  const params: (string | number)[] = [s.id];
  if (s.region) {
    where.push("i.district = ?");
    params.push(s.region);
  }
  if (s.segment) {
    where.push("c.farmer_type = ?");
    params.push(s.segment);
  }
  return { where: where.join(" AND "), params };
}

const FROM = `FROM invoice_items ii
  JOIN invoices i ON i.id = ii.invoice_id
  JOIN products p ON p.id = ii.product_id
  LEFT JOIN customers c ON c.id = i.customer_id`;

/**
 * Fraction of an invoice line that was NOT returned (sales_returns are per invoice + product, so they are spread
 * across duplicate lines of the same product pro rata). Returns net out of the ORIGINAL invoice's month, not the return date.
 */
const KEPT = `(1.0 - COALESCE((SELECT SUM(r.qty) FROM sales_returns r WHERE r.invoice_id = ii.invoice_id AND r.product_id = ii.product_id), 0) * 1.0
  / (SELECT SUM(x.qty) FROM invoice_items x WHERE x.invoice_id = ii.invoice_id AND x.product_id = ii.product_id))`;

export function resolveEndMonth(o: SeriesOptions = {}): string {
  return o.endMonth ?? lastCompleteMonth(o.asOf ?? todayString());
}

/** Units sold per calendar month, zero-filled from the first month with a sale up to the last complete month. */
export function getMonthlySeries(db: DB, s: Scope, o: SeriesOptions = {}): MonthlySeries {
  const endMonth = resolveEndMonth(o);
  const { where, params } = scopeFilter(s);
  const found = rows<{ ym: string; qty: number }>(
    db,
    `SELECT substr(i.date, 1, 7) AS ym, ROUND(SUM(ii.qty * ${KEPT})) AS qty ${FROM}
     WHERE ${where} AND i.date < ? GROUP BY ym ORDER BY ym`,
    ...params,
    `${addMonths(endMonth, 1)}-01`,
  );
  if (found.length === 0) return { months: [], values: [], startMonth: null, endMonth };
  const byMonth = new Map(found.map((r) => [r.ym, Number(r.qty)]));
  const startMonth = found[0].ym;
  const months = monthRange(startMonth, endMonth);
  return { months, values: months.map((m) => byMonth.get(m) ?? 0), startMonth, endMonth };
}

/* ------------------------------ breakdowns ------------------------------- */

export type MonthProfileRow = { month: number; label: string; season: Season; total: number; occurrences: number; avg: number };
export type SeasonProfileRow = { season: Season; months: string; total: number; occurrences: number; avgPerMonth: number; share: number };
export type YearProfileRow = { year: number; total: number; months: number; avgPerMonth: number };
export type DimensionRow = { label: string; units: number; revenue: number; share: number };

/** Average units per calendar month (Jan..Dec) over all years in the series. Pure. */
export function monthProfile(months: string[], values: number[]): MonthProfileRow[] {
  const total = new Array<number>(12).fill(0);
  const occ = new Array<number>(12).fill(0);
  months.forEach((ym, i) => {
    const m = parseMonth(ym).month - 1;
    total[m] += values[i];
    occ[m] += 1;
  });
  return total.map((t, i) => ({
    month: i + 1,
    label: MONTH_NAMES[i],
    season: seasonOf(i + 1),
    total: t,
    occurrences: occ[i],
    avg: occ[i] ? t / occ[i] : 0,
  }));
}

/** Kharif / Rabi / Zaid totals and the average units per month inside each season. Pure. */
export function seasonProfile(months: string[], values: number[]): SeasonProfileRow[] {
  const acc: Record<Season, { total: number; occ: number }> = { Kharif: { total: 0, occ: 0 }, Rabi: { total: 0, occ: 0 }, Zaid: { total: 0, occ: 0 } };
  months.forEach((ym, i) => {
    const s = seasonOf(parseMonth(ym).month);
    acc[s].total += values[i];
    acc[s].occ += 1;
  });
  const grand = values.reduce((a, b) => a + b, 0);
  return (["Kharif", "Rabi", "Zaid"] as Season[]).map((season) => ({
    season,
    months: SEASON_MONTHS[season],
    total: acc[season].total,
    occurrences: acc[season].occ,
    avgPerMonth: acc[season].occ ? acc[season].total / acc[season].occ : 0,
    share: grand ? acc[season].total / grand : 0,
  }));
}

/** Calendar-year totals. Years with fewer than 12 months of data (first/last) show their month count. Pure. */
export function yearProfile(months: string[], values: number[]): YearProfileRow[] {
  const acc = new Map<number, { total: number; months: number }>();
  months.forEach((ym, i) => {
    const y = parseMonth(ym).year;
    const a = acc.get(y) ?? { total: 0, months: 0 };
    a.total += values[i];
    a.months += 1;
    acc.set(y, a);
  });
  return [...acc.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([year, a]) => ({ year, total: a.total, months: a.months, avgPerMonth: a.months ? a.total / a.months : 0 }));
}

function dimension(db: DB, s: Scope, expr: string, endMonth: string): DimensionRow[] {
  const { where, params } = scopeFilter({ scope: s.scope, id: s.id });
  const found = rows<{ label: string; units: number; revenue: number }>(
    db,
    `SELECT ${expr} AS label, ROUND(SUM(ii.qty * ${KEPT})) AS units, ROUND(SUM(ii.taxable * ${KEPT})) AS revenue ${FROM}
     WHERE ${where} AND i.date < ? GROUP BY label ORDER BY units DESC, label`,
    ...params,
    `${addMonths(endMonth, 1)}-01`,
  );
  const grand = found.reduce((a, r) => a + Number(r.units), 0);
  return found.map((r) => ({ label: r.label, units: Number(r.units), revenue: Number(r.revenue), share: grand ? Number(r.units) / grand : 0 }));
}

export type Breakdowns = {
  series: MonthlySeries;
  byMonth: MonthProfileRow[];
  bySeason: SeasonProfileRow[];
  byYear: YearProfileRow[];
  byRegion: DimensionRow[];
  bySegment: DimensionRow[];
};

/** All breakdown tables for a scope. Region = invoices.district; segment = customers.farmer_type. */
export function getBreakdowns(db: DB, s: Scope, o: SeriesOptions = {}): Breakdowns {
  const series = getMonthlySeries(db, { scope: s.scope, id: s.id }, o);
  return {
    series,
    byMonth: monthProfile(series.months, series.values),
    bySeason: seasonProfile(series.months, series.values),
    byYear: yearProfile(series.months, series.values),
    byRegion: dimension(db, s, "COALESCE(NULLIF(i.district, ''), 'Unknown')", series.endMonth),
    bySegment: dimension(db, s, "COALESCE(c.farmer_type, 'unknown')", series.endMonth),
  };
}

/* ------------------------------- look-ups -------------------------------- */

export type ScopeOption = { id: number; name: string; group?: string };

export function listCategories(db: DB): ScopeOption[] {
  return rows<ScopeOption>(db, "SELECT id, name, kind AS \"group\" FROM categories ORDER BY (kind = 'machine') DESC, name");
}

export function listProducts(db: DB): ScopeOption[] {
  return rows<ScopeOption>(
    db,
    "SELECT p.id, p.name, c.name AS \"group\" FROM products p JOIN categories c ON c.id = p.category_id WHERE p.active = 1 ORDER BY c.name, p.name",
  );
}

export function getScopeName(db: DB, scope: ScopeType, id: number): string | null {
  const r = db.prepare(scope === "category" ? "SELECT name FROM categories WHERE id = ?" : "SELECT name FROM products WHERE id = ?").get(id) as { name: string } | undefined;
  return r ? r.name : null;
}
