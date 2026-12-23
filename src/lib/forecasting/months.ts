/**
 * Calendar-month helpers. A month is the string "YYYY-MM". Pure functions, no dependencies, so the forecasting
 * code can be unit-tested directly with `node --test`.
 */

export const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

export type Season = "Kharif" | "Rabi" | "Zaid";

/** Indian agricultural seasons: Kharif Jun-Oct, Rabi Nov-Mar, Zaid Apr-May. `month` is 1..12. */
export function seasonOf(month: number): Season {
  if (month >= 6 && month <= 10) return "Kharif";
  if (month >= 11 || month <= 3) return "Rabi";
  return "Zaid";
}

export const SEASON_MONTHS: Record<Season, string> = {
  Kharif: "Jun-Oct",
  Rabi: "Nov-Mar",
  Zaid: "Apr-May",
};

export function parseMonth(ym: string): { year: number; month: number } {
  const m = /^(\d{4})-(\d{2})/.exec(ym);
  if (!m) throw new Error(`Invalid month: ${ym}`);
  return { year: Number(m[1]), month: Number(m[2]) };
}

export function formatMonth(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

/** Add n (may be negative) calendar months to "YYYY-MM". */
export function addMonths(ym: string, n: number): string {
  const { year, month } = parseMonth(ym);
  const idx = year * 12 + (month - 1) + n;
  return formatMonth(Math.floor(idx / 12), (idx % 12 + 12) % 12 + 1);
}

/** Number of months from a to b (b - a). */
export function monthDiff(a: string, b: string): number {
  const x = parseMonth(a);
  const y = parseMonth(b);
  return (y.year - x.year) * 12 + (y.month - x.month);
}

/** Inclusive list of months from a to b. Empty if b < a. */
export function monthRange(a: string, b: string): string[] {
  const n = monthDiff(a, b);
  const out: string[] = [];
  for (let i = 0; i <= n; i++) out.push(addMonths(a, i));
  return out;
}

/** "2026-11" for any date in December 2026: the last COMPLETE calendar month before `asOf` (YYYY-MM-DD). */
export function lastCompleteMonth(asOf: string): string {
  return addMonths(asOf.slice(0, 7), -1);
}

/** Today as YYYY-MM-DD (local). */
export function todayString(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** "Nov 2026" */
export function monthLabel(ym: string): string {
  const { year, month } = parseMonth(ym);
  return `${MONTH_NAMES[month - 1]} ${year}`;
}

/** "Nov 26" (compact, for chart axes) */
export function monthShort(ym: string): string {
  const { year, month } = parseMonth(ym);
  return `${MONTH_NAMES[month - 1]} ${String(year).slice(2)}`;
}
