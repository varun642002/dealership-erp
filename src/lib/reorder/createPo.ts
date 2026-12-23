/**
 * Turn selected reorder recommendations into DRAFT purchase orders, one per supplier.
 * Implemented locally (purchase_orders / purchase_items tables) to avoid depending on the procurement module.
 * The caller supplies `nextNo` (the app passes () => nextNumber(db, "PO")) so this file stays testable without
 * server-only imports. Must run inside a transaction (defineAction provides one).
 */
import type { DB } from "@/lib/db";

export type PoLineInput = { productId: number; qty: number; unitCost: number; leadTimeDays?: number };
export type PoGroup = { supplierId: number; lines: PoLineInput[] };

export type PoCandidate = PoLineInput & { supplierId: number | null };

/** Group candidate lines by supplier; lines without a supplier are returned separately. */
export function groupBySupplier(items: PoCandidate[]): { groups: PoGroup[]; noSupplier: number[] } {
  const map = new Map<number, PoLineInput[]>();
  const noSupplier: number[] = [];
  for (const it of items) {
    if (it.supplierId === null) {
      noSupplier.push(it.productId);
      continue;
    }
    const lines = map.get(it.supplierId) ?? [];
    lines.push({ productId: it.productId, qty: it.qty, unitCost: it.unitCost, leadTimeDays: it.leadTimeDays });
    map.set(it.supplierId, lines);
  }
  return { groups: [...map.entries()].map(([supplierId, lines]) => ({ supplierId, lines })), noSupplier };
}

function isoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function plusDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + days);
  return isoDate(d);
}

export type CreatedPo = { id: number; no: string; supplierId: number; total: number; lines: number };

export function createDraftPurchaseOrders(
  db: DB,
  groups: PoGroup[],
  nextNo: () => string,
  today: string = isoDate(new Date()),
): CreatedPo[] {
  const insPo = db.prepare(
    "INSERT INTO purchase_orders(no, supplier_id, date, status, total, paid, expected_date, source) VALUES(?,?,?,'draft',?,0,?,'reorder_recommendation')",
  );
  const insItem = db.prepare("INSERT INTO purchase_items(po_id, product_id, qty, unit_cost) VALUES(?,?,?,?)");
  const out: CreatedPo[] = [];
  for (const g of groups) {
    const total = g.lines.reduce((a, l) => a + l.qty * l.unitCost, 0);
    const lead = g.lines.reduce((m, l) => Math.max(m, l.leadTimeDays ?? 0), 0);
    const no = nextNo();
    const id = Number(insPo.run(no, g.supplierId, today, total, plusDays(today, lead)).lastInsertRowid);
    for (const l of g.lines) insItem.run(id, l.productId, l.qty, l.unitCost);
    out.push({ id, no, supplierId: g.supplierId, total, lines: g.lines.length });
  }
  return out;
}
