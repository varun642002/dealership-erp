import { addDays, todayISO } from "@/lib/dates";

export type DateRange = { from: string; to: string };

const ISO = /^\d{4}-\d{2}-\d{2}$/;

function validDate(v: string | undefined): v is string {
  return !!v && ISO.test(v) && !Number.isNaN(new Date(v + "T00:00:00").getTime());
}

/** First day of the month `n` months before the month of `iso`. */
export function monthStartBack(iso: string, n: number): string {
  const y = Number(iso.slice(0, 4));
  const m = Number(iso.slice(5, 7)) - 1;
  const d = new Date(Date.UTC(y, m - n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

/** from/to search params -> a valid inclusive range. Defaults to the last 12 calendar months up to today. */
export function parseRange(sp: { from?: string | string[]; to?: string | string[] }): DateRange {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const today = todayISO();
  const toRaw = one(sp.to);
  const fromRaw = one(sp.from);
  const to = validDate(toRaw) ? toRaw : today;
  const from = validDate(fromRaw) ? fromRaw : monthStartBack(to, 11);
  return from <= to ? { from, to } : { from: to, to: from };
}

export function rangeQuery(r: DateRange): string {
  return new URLSearchParams({ from: r.from, to: r.to }).toString();
}

/** Whole months between the month of `from` and the month of `to`, inclusive. */
export function monthsInRange(r: DateRange): number {
  return (Number(r.to.slice(0, 4)) - Number(r.from.slice(0, 4))) * 12 + Number(r.to.slice(5, 7)) - Number(r.from.slice(5, 7)) + 1;
}

export function daysAgo(n: number, from: string = todayISO()): string {
  return addDays(from, -n);
}

export function monthShortLabel(ym: string): string {
  const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${names[Number(ym.slice(5, 7)) - 1]} ${ym.slice(2, 4)}`;
}

/** Every YYYY-MM from the month of `from` to the month of `to`, oldest first. */
export function monthList(r: DateRange): string[] {
  const out: string[] = [];
  let y = Number(r.from.slice(0, 4));
  let m = Number(r.from.slice(5, 7));
  const endY = Number(r.to.slice(0, 4));
  const endM = Number(r.to.slice(5, 7));
  while (y < endY || (y === endY && m <= endM)) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}
