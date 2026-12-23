import { all, type DB } from "@/lib/db";
import { todayISO } from "@/lib/dates";
import { PO_BILLED_EXPR } from "@/lib/procurement";
import { bucketFor, daysBetween, emptyBuckets, type AgeingBucket, type BucketTotals } from "./receivables";

export type PayableOrder = {
  poId: number;
  no: string;
  date: string;
  billed: number;
  paid: number;
  balance: number;
  ageDays: number;
  bucket: AgeingBucket;
};

export type PayableSupplier = {
  supplierId: number;
  name: string;
  phone: string | null;
  outstanding: number;
  buckets: BucketTotals;
  orders: PayableOrder[];
};

export type PayablesSummary = {
  asOf: string;
  total: number;
  /** value of ordered-but-not-yet-received purchase orders (a commitment, not yet a liability) */
  committed: number;
  buckets: BucketTotals;
  suppliers: PayableSupplier[];
};

/** What we owe suppliers: received purchase orders (max of PO total / supplier invoices) minus supplier payments. */
export function getPayablesSummary(db: DB, asOf: string = todayISO()): PayablesSummary {
  const rows = all<{ id: number; no: string; date: string; paid: number; billed: number; supplier_id: number; name: string; phone: string | null }>(
    db,
    `SELECT po.id, po.no, po.date, po.paid, ${PO_BILLED_EXPR} AS billed, po.supplier_id, s.name, s.phone
       FROM purchase_orders po JOIN suppliers s ON s.id = po.supplier_id
      WHERE po.status = 'received' AND ${PO_BILLED_EXPR} > po.paid
      ORDER BY po.date, po.id`,
  );
  const bySupplier = new Map<number, PayableSupplier>();
  const buckets = emptyBuckets();
  let total = 0;
  for (const r of rows) {
    const balance = r.billed - r.paid;
    const ageDays = Math.max(daysBetween(r.date, asOf), 0);
    const bucket = bucketFor(ageDays);
    let s = bySupplier.get(r.supplier_id);
    if (!s) {
      s = { supplierId: r.supplier_id, name: r.name, phone: r.phone, outstanding: 0, buckets: emptyBuckets(), orders: [] };
      bySupplier.set(r.supplier_id, s);
    }
    s.outstanding += balance;
    s.buckets[bucket] += balance;
    s.orders.push({ poId: r.id, no: r.no, date: r.date, billed: r.billed, paid: r.paid, balance, ageDays, bucket });
    buckets[bucket] += balance;
    total += balance;
  }
  const committedRow = all<{ s: number }>(db, "SELECT COALESCE(SUM(total - paid), 0) AS s FROM purchase_orders WHERE status = 'ordered'")[0];
  return {
    asOf,
    total,
    committed: committedRow?.s ?? 0,
    buckets,
    suppliers: [...bySupplier.values()].sort((a, b) => b.outstanding - a.outstanding),
  };
}
