import type { RegisterFilters } from "./queries";

type SP = Record<string, string | string[] | undefined>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** URL search params -> stock register filters (used by the page and the CSV export so both always agree). */
export function parseRegisterFilters(sp: SP): RegisterFilters & { q: string } {
  const kind = first(sp.kind);
  const category = Number(first(sp.category));
  return {
    q: (first(sp.q) ?? "").trim().slice(0, 80),
    kind: kind === "machine" || kind === "part" ? kind : null,
    categoryId: Number.isInteger(category) && category > 0 ? category : null,
    status: first(sp.status) === "low" ? "low" : "all",
  };
}
