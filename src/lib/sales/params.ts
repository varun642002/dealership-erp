/** Helpers for reading Next.js searchParams / route params safely. */
export type SP = Record<string, string | string[] | undefined>;

export function str(v: string | string[] | undefined): string {
  const s = Array.isArray(v) ? v[0] : v;
  return (s ?? "").trim().slice(0, 100);
}

export function int(v: string | string[] | undefined): number | undefined {
  const n = Number(str(v));
  return Number.isInteger(n) && n > 0 ? n : undefined;
}

export function isoDate(v: string | string[] | undefined): string | undefined {
  const s = str(v);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : undefined;
}

/** Route param -> positive integer, or null. */
export function paramId(v: string): number | null {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
}
