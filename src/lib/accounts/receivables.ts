import { all, type DB } from "@/lib/db";
import { todayISO } from "@/lib/dates";
import { retValue } from "@/lib/db/returns-sql";

export const AGEING_BUCKETS = ["0-30", "31-60", "61-90", "90+"] as const;
export type AgeingBucket = (typeof AGEING_BUCKETS)[number];

export type BucketTotals = Record<AgeingBucket, number>;

export function bucketFor(ageDays: number): AgeingBucket {
  if (ageDays <= 30) return "0-30";
  if (ageDays <= 60) return "31-60";
  if (ageDays <= 90) return "61-90";
  return "90+";
}

export function emptyBuckets(): BucketTotals {
  return { "0-30": 0, "31-60": 0, "61-90": 0, "90+": 0 };
}

/** Whole days between two YYYY-MM-DD dates (b - a), timezone-safe. */
export function daysBetween(a: string, b: string): number {
  const [ay, am, ad] = a.slice(0, 10).split("-").map(Number);
  const [by, bm, bd] = b.slice(0, 10).split("-").map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000);
}

export type ReceivableInvoice = {
  id: number;
  no: string;
  date: string;
  total: number;
  paid: number;
  balance: number;
  ageDays: number;
  bucket: AgeingBucket;
};

export type ReceivableCustomer = {
  customerId: number;
  name: string;
  phone: string;
  outstanding: number;
  buckets: BucketTotals;
  invoices: ReceivableInvoice[];
};

export type ReceivablesSummary = {
  asOf: string;
  total: number;
  invoiceCount: number;
  buckets: BucketTotals;
  customers: ReceivableCustomer[];
};

/**
 * Unpaid/partial invoices (cancelled excluded), grouped by customer with ageing from the invoice date. Largest balance first.
 * Sales returns act as a credit note: the returned value (qty x line rate, GST incl.) reduces the balance, never below 0.
 * Invoice total/paid are shown unchanged. Limitation: a return larger than the unpaid balance leaves a customer refund that is not tracked here.
 */
export function getReceivablesSummary(db: DB, asOf: string = todayISO()): ReceivablesSummary {
  const rows = all<{ id: number; no: string; date: string; total: number; paid: number; customer_id: number; name: string; phone: string; returned: number }>(
    db,
    `SELECT i.id, i.no, i.date, i.total, i.paid, i.customer_id, c.name, c.phone, ${retValue("i")} AS returned
       FROM invoices i JOIN customers c ON c.id = i.customer_id
      WHERE i.status IN ('unpaid','partial') AND i.total - i.paid > 0
      ORDER BY i.date, i.id`,
  );
  const byCustomer = new Map<number, ReceivableCustomer>();
  const buckets = emptyBuckets();
  let total = 0;
  let count = 0;
  for (const r of rows) {
    const balance = Math.max(0, r.total - r.paid - r.returned);
    if (balance === 0) continue;
    count++;
    const ageDays = Math.max(daysBetween(r.date, asOf), 0);
    const bucket = bucketFor(ageDays);
    let c = byCustomer.get(r.customer_id);
    if (!c) {
      c = { customerId: r.customer_id, name: r.name, phone: r.phone, outstanding: 0, buckets: emptyBuckets(), invoices: [] };
      byCustomer.set(r.customer_id, c);
    }
    c.outstanding += balance;
    c.buckets[bucket] += balance;
    c.invoices.push({ id: r.id, no: r.no, date: r.date, total: r.total, paid: r.paid, balance, ageDays, bucket });
    buckets[bucket] += balance;
    total += balance;
  }
  const customers = [...byCustomer.values()].sort((a, b) => b.outstanding - a.outstanding);
  return { asOf, total, invoiceCount: count, buckets, customers };
}
