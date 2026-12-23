import { all, get, run, type DB } from "@/lib/db";
import { moveStock } from "@/lib/db/stock";
import { addDays, todayISO } from "@/lib/dates";
import { UserError } from "@/lib/errors";
import { nextNumber } from "@/lib/numbering";

export const PO_STATUSES = ["draft", "ordered", "received", "cancelled"] as const;
export type PoStatus = (typeof PO_STATUSES)[number];
export const PO_SOURCES = ["manual", "reorder_recommendation"] as const;
export type PoSource = (typeof PO_SOURCES)[number];
export const PAY_MODES = ["cash", "upi", "bank", "cheque"] as const;
export type PayMode = (typeof PAY_MODES)[number];
export type InvoicePayStatus = "unpaid" | "partial" | "paid";

/** What we owe the supplier for a PO: the larger of the PO total and the supplier invoices recorded against it (SQL expr, alias po). */
export const PO_BILLED_EXPR = "MAX(po.total, COALESCE((SELECT SUM(pi.amount) FROM purchase_invoices pi WHERE pi.po_id = po.id), 0))";

export type PoLineInput = { productId: number; qty: number; unitCost: number };

export type CreatePoInput = {
  supplierId: number;
  lines: PoLineInput[];
  source?: PoSource;
  /** accepted for API symmetry with other modules; purchase_orders has no created_by column (the action's audit row records the user) */
  userId?: number | null;
  date?: string;
  expectedDate?: string | null;
};

/**
 * Creates a purchase order in 'draft' status with its lines. Plain function: call it inside any action's transaction
 * (e.g. the reorder module). Duplicate products are merged. Expected date defaults to today + the longest product lead time.
 */
export function createPurchaseOrderDraft(db: DB, input: CreatePoInput): { id: number; no: string; total: number } {
  if (!get(db, "SELECT 1 AS x FROM suppliers WHERE id = ?", input.supplierId)) throw new UserError("Supplier not found.");
  if (!input.lines.length) throw new UserError("Add at least one product to the purchase order.");

  const merged = new Map<number, PoLineInput>();
  for (const l of input.lines) {
    if (!Number.isInteger(l.qty) || l.qty <= 0) throw new UserError("Quantity must be a whole number greater than zero.");
    if (!Number.isInteger(l.unitCost) || l.unitCost < 0) throw new UserError("Unit cost must be zero or more.");
    const prev = merged.get(l.productId);
    if (prev) {
      const qty = prev.qty + l.qty;
      prev.unitCost = Math.round((prev.unitCost * prev.qty + l.unitCost * l.qty) / qty);
      prev.qty = qty;
    } else {
      merged.set(l.productId, { ...l });
    }
  }

  let lead = 0;
  for (const l of merged.values()) {
    const p = get<{ lead_time_days: number; active: number }>(db, "SELECT lead_time_days, active FROM products WHERE id = ?", l.productId);
    if (!p) throw new UserError("A product on the order no longer exists.");
    if (!p.active) throw new UserError("An inactive product cannot be ordered.");
    lead = Math.max(lead, p.lead_time_days);
  }

  const date = input.date ?? todayISO();
  const expected = input.expectedDate === undefined ? addDays(date, lead) : input.expectedDate;
  const total = [...merged.values()].reduce((s, l) => s + l.qty * l.unitCost, 0);
  const no = nextNumber(db, "PO");
  const id = run(
    db,
    "INSERT INTO purchase_orders(no, supplier_id, date, status, total, expected_date, source) VALUES(?,?,?,'draft',?,?,?)",
    no,
    input.supplierId,
    date,
    total,
    expected,
    input.source ?? "manual",
  ).lastInsertRowid;
  for (const l of merged.values()) {
    run(db, "INSERT INTO purchase_items(po_id, product_id, qty, unit_cost) VALUES(?,?,?,?)", id, l.productId, l.qty, l.unitCost);
  }
  return { id, no, total };
}

export type PoRow = {
  id: number;
  no: string;
  supplier_id: number;
  supplier_name: string;
  date: string;
  status: PoStatus;
  total: number;
  paid: number;
  billed: number;
  expected_date: string | null;
  source: PoSource;
  item_count: number;
};

export function listPurchaseOrders(db: DB, f: { status?: string; q?: string; supplierId?: number; limit?: number } = {}): PoRow[] {
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (f.status && (PO_STATUSES as readonly string[]).includes(f.status)) {
    where.push("po.status = ?");
    params.push(f.status);
  }
  if (f.supplierId) {
    where.push("po.supplier_id = ?");
    params.push(f.supplierId);
  }
  if (f.q?.trim()) {
    where.push("(po.no LIKE ? OR s.name LIKE ?)");
    const like = `%${f.q.trim()}%`;
    params.push(like, like);
  }
  return all<PoRow>(
    db,
    `SELECT po.id, po.no, po.supplier_id, s.name AS supplier_name, po.date, po.status, po.total, po.paid,
            ${PO_BILLED_EXPR} AS billed, po.expected_date, po.source,
            (SELECT COUNT(*) FROM purchase_items x WHERE x.po_id = po.id) AS item_count
       FROM purchase_orders po JOIN suppliers s ON s.id = po.supplier_id
      ${where.length ? "WHERE " + where.join(" AND ") : ""}
      ORDER BY po.date DESC, po.id DESC LIMIT ${Math.min(Math.max(f.limit ?? 500, 1), 2000)}`,
    ...params,
  );
}

export type PoItemRow = {
  id: number;
  product_id: number;
  sku: string;
  name: string;
  serialized: number;
  qty: number;
  unit_cost: number;
  line_total: number;
};
export type PoInvoiceRow = { id: number; supplier_invoice_no: string; date: string; amount: number; payment_status: InvoicePayStatus };
export type PoPaymentRow = { id: number; amount: number; mode: PayMode; date: string };

export type PoDetail = {
  po: PoRow & { supplier_phone: string | null; supplier_gstin: string | null };
  items: PoItemRow[];
  invoices: PoInvoiceRow[];
  payments: PoPaymentRow[];
  balance: number;
};

export function getPurchaseOrder(db: DB, id: number): PoDetail | null {
  const po = get<PoDetail["po"]>(
    db,
    `SELECT po.id, po.no, po.supplier_id, s.name AS supplier_name, s.phone AS supplier_phone, s.gstin AS supplier_gstin, po.date, po.status,
            po.total, po.paid, ${PO_BILLED_EXPR} AS billed, po.expected_date, po.source,
            (SELECT COUNT(*) FROM purchase_items x WHERE x.po_id = po.id) AS item_count
       FROM purchase_orders po JOIN suppliers s ON s.id = po.supplier_id WHERE po.id = ?`,
    id,
  );
  if (!po) return null;
  const items = all<PoItemRow>(
    db,
    `SELECT pi.id, pi.product_id, p.sku, p.name, p.serialized, pi.qty, pi.unit_cost, pi.qty * pi.unit_cost AS line_total
       FROM purchase_items pi JOIN products p ON p.id = pi.product_id WHERE pi.po_id = ? ORDER BY pi.id`,
    id,
  );
  const invoices = all<PoInvoiceRow>(
    db,
    "SELECT id, supplier_invoice_no, date, amount, payment_status FROM purchase_invoices WHERE po_id = ? ORDER BY date, id",
    id,
  );
  const payments = all<PoPaymentRow>(db, "SELECT id, amount, mode, date FROM supplier_payments WHERE po_id = ? ORDER BY date, id", id);
  return { po, items, invoices, payments, balance: Math.max(po.billed - po.paid, 0) };
}

export function markPurchaseOrdered(db: DB, poId: number): void {
  const po = get<{ status: PoStatus }>(db, "SELECT status FROM purchase_orders WHERE id = ?", poId);
  if (!po) throw new UserError("Purchase order not found.");
  const r = run(db, "UPDATE purchase_orders SET status = 'ordered' WHERE id = ? AND status = 'draft'", poId);
  if (r.changes === 0) throw new UserError(`Only a draft order can be marked as ordered (this one is ${po.status}).`);
}

export function cancelPurchaseOrder(db: DB, poId: number): void {
  const po = get<{ status: PoStatus; paid: number }>(db, "SELECT status, paid FROM purchase_orders WHERE id = ?", poId);
  if (!po) throw new UserError("Purchase order not found.");
  if (po.status !== "draft" && po.status !== "ordered") throw new UserError(`A ${po.status} order cannot be cancelled.`);
  if (po.paid > 0) throw new UserError("Payments are already recorded against this order, so it cannot be cancelled.");
  run(db, "UPDATE purchase_orders SET status = 'cancelled' WHERE id = ?", poId);
}

export type ReceivedUnit = {
  itemId: number;
  serialNo?: string | null;
  chassisNo: string;
  engineNo?: string | null;
  mfgYear?: number | null;
};

/**
 * Receives goods for an 'ordered' PO atomically (caller supplies the transaction): status -> received, stock +qty for every
 * line (type 'purchase', ref purchase_order), and for serialized products one machine_units row per piece (status in_stock).
 * A second call fails because the status guard no longer matches.
 */
export function receivePurchaseOrder(db: DB, input: { poId: number; units: ReceivedUnit[]; userId?: number | null }): { lines: number; units: number } {
  const po = get<{ status: PoStatus }>(db, "SELECT status FROM purchase_orders WHERE id = ?", input.poId);
  if (!po) throw new UserError("Purchase order not found.");
  if (po.status === "received") throw new UserError("This order has already been received.");
  if (po.status !== "ordered") throw new UserError(`Only an ordered purchase order can be received (this one is ${po.status}).`);

  const items = all<{ id: number; product_id: number; qty: number; unit_cost: number; serialized: number; name: string }>(
    db,
    `SELECT pi.id, pi.product_id, pi.qty, pi.unit_cost, p.serialized, p.name
       FROM purchase_items pi JOIN products p ON p.id = pi.product_id WHERE pi.po_id = ? ORDER BY pi.id`,
    input.poId,
  );
  if (!items.length) throw new UserError("This order has no lines.");

  const byItem = new Map<number, ReceivedUnit[]>();
  for (const u of input.units) {
    const list = byItem.get(u.itemId) ?? [];
    list.push(u);
    byItem.set(u.itemId, list);
  }
  const itemIds = new Set(items.map((i) => i.id));
  for (const id of byItem.keys()) if (!itemIds.has(id)) throw new UserError("Unit details were supplied for a line that is not on this order.");

  const seen = new Set<string>();
  const prepared: { item: (typeof items)[number]; unit: ReceivedUnit & { chassisNo: string } }[] = [];
  for (const item of items) {
    const units = byItem.get(item.id) ?? [];
    if (!item.serialized) {
      if (units.length) throw new UserError(`${item.name} is not a serialized product; remove its unit details.`);
      continue;
    }
    if (units.length !== item.qty) {
      throw new UserError(`${item.name}: enter chassis details for all ${item.qty} unit(s) (got ${units.length}).`);
    }
    for (const u of units) {
      const chassis = u.chassisNo.trim().toUpperCase();
      if (!chassis) throw new UserError(`${item.name}: chassis number is required for every unit.`);
      if (seen.has(chassis)) throw new UserError(`Chassis number ${chassis} is entered more than once.`);
      seen.add(chassis);
      if (get(db, "SELECT 1 AS x FROM machine_units WHERE chassis_no = ?", chassis)) {
        throw new UserError(`Chassis number ${chassis} already exists in stock.`);
      }
      prepared.push({ item, unit: { ...u, chassisNo: chassis } });
    }
  }

  const flip = run(db, "UPDATE purchase_orders SET status = 'received' WHERE id = ? AND status = 'ordered'", input.poId);
  if (flip.changes === 0) throw new UserError("This order has already been received.");

  for (const item of items) {
    moveStock(db, {
      productId: item.product_id,
      qtyDelta: item.qty,
      type: "purchase",
      refType: "purchase_order",
      refId: input.poId,
      userId: input.userId ?? null,
    });
  }
  for (const { item, unit } of prepared) {
    run(
      db,
      "INSERT INTO machine_units(product_id, serial_no, chassis_no, engine_no, mfg_year, status, cost) VALUES(?,?,?,?,?,'in_stock',?)",
      item.product_id,
      unit.serialNo?.trim() || null,
      unit.chassisNo,
      unit.engineNo?.trim() || null,
      unit.mfgYear ?? null,
      item.unit_cost,
    );
  }
  return { lines: items.length, units: prepared.length };
}

/** Re-derives po.paid from supplier_payments and allocates it across the PO's supplier invoices oldest-first. */
export function refreshPoPayments(db: DB, poId: number): void {
  const paid = get<{ s: number }>(db, "SELECT COALESCE(SUM(amount), 0) AS s FROM supplier_payments WHERE po_id = ?", poId)?.s ?? 0;
  run(db, "UPDATE purchase_orders SET paid = ? WHERE id = ?", paid, poId);
  let remaining = paid;
  for (const inv of all<{ id: number; amount: number }>(db, "SELECT id, amount FROM purchase_invoices WHERE po_id = ? ORDER BY date, id", poId)) {
    const status: InvoicePayStatus = remaining >= inv.amount ? "paid" : remaining > 0 ? "partial" : "unpaid";
    remaining = Math.max(remaining - inv.amount, 0);
    run(db, "UPDATE purchase_invoices SET payment_status = ? WHERE id = ?", status, inv.id);
  }
}

export function recordPurchaseInvoice(
  db: DB,
  input: { poId: number; supplierInvoiceNo: string; date: string; amount: number },
): { id: number } {
  const po = get<{ status: PoStatus; supplier_id: number }>(db, "SELECT status, supplier_id FROM purchase_orders WHERE id = ?", input.poId);
  if (!po) throw new UserError("Purchase order not found.");
  if (po.status !== "ordered" && po.status !== "received") {
    throw new UserError("Supplier invoices can only be recorded against ordered or received purchase orders.");
  }
  if (!Number.isInteger(input.amount) || input.amount <= 0) throw new UserError("Invoice amount must be greater than zero.");
  const no = input.supplierInvoiceNo.trim();
  if (!no) throw new UserError("Supplier invoice number is required.");
  const dup = get(
    db,
    `SELECT 1 AS x FROM purchase_invoices pi JOIN purchase_orders o ON o.id = pi.po_id
      WHERE o.supplier_id = ? AND pi.supplier_invoice_no = ? COLLATE NOCASE`,
    po.supplier_id,
    no,
  );
  if (dup) throw new UserError("This supplier invoice number is already recorded.");
  const id = run(
    db,
    "INSERT INTO purchase_invoices(po_id, supplier_invoice_no, date, amount, payment_status) VALUES(?,?,?,?,'unpaid')",
    input.poId,
    no,
    input.date,
    input.amount,
  ).lastInsertRowid;
  refreshPoPayments(db, input.poId);
  return { id };
}

export function recordSupplierPayment(
  db: DB,
  input: { poId: number; amount: number; mode: PayMode; date: string },
): { id: number; balance: number } {
  const po = get<{ status: PoStatus; paid: number; billed: number }>(
    db,
    `SELECT po.status, po.paid, ${PO_BILLED_EXPR} AS billed FROM purchase_orders po WHERE po.id = ?`,
    input.poId,
  );
  if (!po) throw new UserError("Purchase order not found.");
  if (po.status !== "ordered" && po.status !== "received") {
    throw new UserError("Payments can only be recorded against ordered or received purchase orders.");
  }
  if (!Number.isInteger(input.amount) || input.amount <= 0) throw new UserError("Payment amount must be greater than zero.");
  const due = po.billed - po.paid;
  if (input.amount > due) throw new UserError("Payment exceeds the outstanding amount on this order.", { amount: "Exceeds outstanding" });
  const id = run(db, "INSERT INTO supplier_payments(po_id, amount, mode, date) VALUES(?,?,?,?)", input.poId, input.amount, input.mode, input.date).lastInsertRowid;
  refreshPoPayments(db, input.poId);
  return { id, balance: due - input.amount };
}

export type PurchaseInvoiceRow = {
  id: number;
  po_id: number;
  po_no: string;
  supplier_id: number;
  supplier_name: string;
  supplier_invoice_no: string;
  date: string;
  amount: number;
  payment_status: InvoicePayStatus;
  po_balance: number;
};

export function listPurchaseInvoices(db: DB, f: { status?: string; q?: string } = {}): PurchaseInvoiceRow[] {
  const where: string[] = [];
  const params: string[] = [];
  if (f.status === "unpaid" || f.status === "partial" || f.status === "paid") {
    where.push("pi.payment_status = ?");
    params.push(f.status);
  }
  if (f.q?.trim()) {
    where.push("(pi.supplier_invoice_no LIKE ? OR po.no LIKE ? OR s.name LIKE ?)");
    const like = `%${f.q.trim()}%`;
    params.push(like, like, like);
  }
  return all<PurchaseInvoiceRow>(
    db,
    `SELECT pi.id, pi.po_id, po.no AS po_no, po.supplier_id, s.name AS supplier_name, pi.supplier_invoice_no, pi.date, pi.amount,
            pi.payment_status, MAX(${PO_BILLED_EXPR} - po.paid, 0) AS po_balance
       FROM purchase_invoices pi JOIN purchase_orders po ON po.id = pi.po_id JOIN suppliers s ON s.id = po.supplier_id
      ${where.length ? "WHERE " + where.join(" AND ") : ""}
      ORDER BY pi.date DESC, pi.id DESC LIMIT 500`,
    ...params,
  );
}

/** Ordered/received POs (newest first) that a supplier invoice or payment can be recorded against. */
export function listBillablePurchaseOrders(db: DB): { id: number; no: string; supplier_name: string; total: number; billed: number; paid: number; status: PoStatus }[] {
  return all(
    db,
    `SELECT po.id, po.no, s.name AS supplier_name, po.total, ${PO_BILLED_EXPR} AS billed, po.paid, po.status
       FROM purchase_orders po JOIN suppliers s ON s.id = po.supplier_id
      WHERE po.status IN ('ordered','received') ORDER BY po.date DESC, po.id DESC`,
  );
}

export type SupplierRow = {
  id: number;
  name: string;
  gstin: string | null;
  phone: string | null;
  state: string | null;
  product_count: number;
  order_count: number;
  outstanding: number;
};

export function listSuppliers(db: DB, q?: string): SupplierRow[] {
  const like = `%${(q ?? "").trim()}%`;
  return all<SupplierRow>(
    db,
    `SELECT s.id, s.name, s.gstin, s.phone, s.state,
            (SELECT COUNT(*) FROM supplier_products sp WHERE sp.supplier_id = s.id) AS product_count,
            (SELECT COUNT(*) FROM purchase_orders po WHERE po.supplier_id = s.id AND po.status <> 'cancelled') AS order_count,
            COALESCE((SELECT SUM(MAX(${PO_BILLED_EXPR} - po.paid, 0)) FROM purchase_orders po WHERE po.supplier_id = s.id AND po.status = 'received'), 0) AS outstanding
       FROM suppliers s
      WHERE (? = '%%' OR s.name LIKE ? OR s.phone LIKE ? OR s.gstin LIKE ? OR s.state LIKE ?)
      ORDER BY s.name`,
    like,
    like,
    like,
    like,
    like,
  );
}

export type SupplierDetail = {
  supplier: { id: number; name: string; gstin: string | null; phone: string | null; state: string | null };
  products: { id: number; sku: string; name: string; stock_qty: number; purchase_price: number; primary: number }[];
  orders: PoRow[];
  totals: { billed: number; paid: number; outstanding: number; committed: number };
};

export function getSupplierDetail(db: DB, id: number): SupplierDetail | null {
  const supplier = get<SupplierDetail["supplier"]>(db, "SELECT id, name, gstin, phone, state FROM suppliers WHERE id = ?", id);
  if (!supplier) return null;
  const products = all<SupplierDetail["products"][number]>(
    db,
    `SELECT p.id, p.sku, p.name, p.stock_qty, p.purchase_price, CASE WHEN p.supplier_id = sp.supplier_id THEN 1 ELSE 0 END AS "primary"
       FROM supplier_products sp JOIN products p ON p.id = sp.product_id WHERE sp.supplier_id = ? ORDER BY p.name`,
    id,
  );
  const orders = listPurchaseOrders(db, { supplierId: id, limit: 200 });
  let billed = 0;
  let paid = 0;
  let outstanding = 0;
  let committed = 0;
  for (const o of orders) {
    if (o.status === "received") {
      billed += o.billed;
      paid += o.paid;
      outstanding += Math.max(o.billed - o.paid, 0);
    } else if (o.status === "ordered") {
      committed += o.total;
    }
  }
  return { supplier, products, orders, totals: { billed, paid, outstanding, committed } };
}
