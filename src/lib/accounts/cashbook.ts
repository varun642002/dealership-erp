import { all, get, type DB } from "@/lib/db";
import { todayISO } from "@/lib/dates";

export type CashBookEntry = {
  date: string;
  kind: "receipt" | "expense" | "supplier_payment";
  ref: string;
  party: string;
  description: string;
  mode: string;
  /** money in, paise */
  inflow: number;
  /** money out, paise */
  outflow: number;
  /** running balance after this entry, paise */
  balance: number;
  /** link target for the source document, if any */
  href: string | null;
};

export type CashBookDay = { date: string; inflow: number; outflow: number; closing: number };

export type CashBook = {
  from: string;
  to: string;
  mode: string | null;
  opening: number;
  entries: CashBookEntry[];
  days: CashBookDay[];
  totals: { inflow: number; outflow: number; closing: number };
};

const MODES = ["cash", "upi", "bank", "cheque", "finance"];

/** All money movements as one UNION: customer payments (in), expenses and supplier payments (out). */
const LEDGER_SQL = `
  SELECT p.date AS date, 'receipt' AS kind, i.no AS ref, c.name AS party,
         'Payment received' || CASE WHEN p.ref_no IS NOT NULL AND p.ref_no <> '' THEN ' (' || p.ref_no || ')' ELSE '' END AS description,
         p.mode AS mode, p.amount AS inflow, 0 AS outflow, 1 AS ord, p.id AS id, '/sales/invoices/' || i.id AS href
    FROM payments p JOIN invoices i ON i.id = p.invoice_id JOIN customers c ON c.id = p.customer_id
  UNION ALL
  SELECT e.date, 'expense', 'EXP-' || e.id, e.category, COALESCE(e.note, e.category), e.mode, 0, e.amount, 2, e.id, NULL
    FROM expenses e
  UNION ALL
  SELECT sp.date, 'supplier_payment', po.no, s.name, 'Supplier payment', sp.mode, 0, sp.amount, 3, sp.id, '/procurement/orders/' || po.id
    FROM supplier_payments sp JOIN purchase_orders po ON po.id = sp.po_id JOIN suppliers s ON s.id = po.supplier_id
`;

function isoDate(v: string | undefined, fallback: string): string {
  return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : fallback;
}

/** Day-wise ledger between two dates (inclusive) with opening balance (everything before `from`) and a running balance. */
export function getCashBook(db: DB, opts: { from?: string; to?: string; mode?: string | null } = {}): CashBook {
  const today = todayISO();
  const to = isoDate(opts.to, today);
  const from = isoDate(opts.from, `${to.slice(0, 7)}-01`);
  const mode = opts.mode && MODES.includes(opts.mode) ? opts.mode : null;
  const modeSql = mode ? "AND mode = ?" : "";
  const modeParams = mode ? [mode] : [];

  const open = get<{ bal: number | null }>(
    db,
    `SELECT SUM(inflow - outflow) AS bal FROM (${LEDGER_SQL}) WHERE date < ? ${modeSql}`,
    from,
    ...modeParams,
  );
  const opening = open?.bal ?? 0;

  const rows = all<Omit<CashBookEntry, "balance"> & { ord: number; id: number }>(
    db,
    `SELECT date, kind, ref, party, description, mode, inflow, outflow, ord, id, href FROM (${LEDGER_SQL})
      WHERE date >= ? AND date <= ? ${modeSql} ORDER BY date, ord, id`,
    from,
    to,
    ...modeParams,
  );

  let balance = opening;
  let inflow = 0;
  let outflow = 0;
  const entries: CashBookEntry[] = [];
  const days: CashBookDay[] = [];
  for (const r of rows) {
    balance += r.inflow - r.outflow;
    inflow += r.inflow;
    outflow += r.outflow;
    entries.push({
      date: r.date,
      kind: r.kind,
      ref: r.ref,
      party: r.party,
      description: r.description,
      mode: r.mode,
      inflow: r.inflow,
      outflow: r.outflow,
      balance,
      href: r.href,
    });
    const last = days[days.length - 1];
    if (last && last.date === r.date) {
      last.inflow += r.inflow;
      last.outflow += r.outflow;
      last.closing = balance;
    } else {
      days.push({ date: r.date, inflow: r.inflow, outflow: r.outflow, closing: balance });
    }
  }
  return { from, to, mode, opening, entries, days, totals: { inflow, outflow, closing: balance } };
}
