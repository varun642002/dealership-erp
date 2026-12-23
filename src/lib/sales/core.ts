import "server-only";
import { all, get, run, type DB } from "@/lib/db";
import { markUnitSold, moveStock, releaseUnit } from "@/lib/db/stock";
import { UserError } from "@/lib/errors";
import { nextNumber } from "@/lib/numbering";
import { getDealerState } from "@/lib/settings";
import { todayISO } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { can, type Role } from "@/lib/permissions";
import {
  MAX_DISCOUNT_PCT_STAFF,
  PAYMENT_MODES,
  SALE_TYPES,
  addMonths,
  computeDoc,
  impliedDiscount,
  paymentStatusFor,
  type PaymentMode,
  type SaleType,
} from "./calc";

export type LineInput = {
  productId: number;
  machineUnitId?: number | null;
  qty: number;
  /** paise, excl. GST. Defaults to the product base price. */
  rate?: number | null;
  /** paise, whole-line discount before tax */
  discount?: number | null;
};

export type ResolvedLine = {
  productId: number;
  machineUnitId: number | null;
  description: string;
  hsn: string | null;
  qty: number;
  rate: number;
  discount: number;
  gstRate: number;
  serialized: boolean;
};

type ItemTable = "quotation_items" | "sales_order_items" | "invoice_items";
type ItemFk = "quotation_id" | "sales_order_id" | "invoice_id";

function assertDate(value: string, label = "Date"): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(new Date(value + "T00:00:00").getTime())) {
    throw new UserError(`${label} must be a valid date (YYYY-MM-DD).`);
  }
  return value;
}

function assertPaise(n: number, label: string): number {
  if (!Number.isInteger(n) || n < 0) throw new UserError(`${label} must be an amount of 0 or more.`);
  return n;
}

/** Validates product/unit/qty/rate/discount for every line and fills defaults. Throws UserError("Item n: ..."). */
export function resolveLines(
  db: DB,
  lines: LineInput[],
  opts: {
    allowReservedUnitIds?: Iterable<number>;
    /** Acting user's role. Roles without catalog.edit may not price a line more than MAX_DISCOUNT_PCT_STAFF below base price. Omitted = no limit (direct lib callers). */
    actorRole?: Role | null;
  } = {},
): ResolvedLine[] {
  if (!lines.length) throw new UserError("Add at least one item.");
  if (lines.length > 60) throw new UserError("A document can have at most 60 items.");
  const allowReserved = new Set(opts.allowReservedUnitIds ?? []);
  const seenUnits = new Set<number>();
  return lines.map((l, i) => {
    const label = `Item ${i + 1}`;
    const p = get<{ id: number; name: string; hsn: string | null; gst_rate: number; base_price: number; serialized: number; active: number }>(
      db,
      "SELECT id, name, hsn, gst_rate, base_price, serialized, active FROM products WHERE id = ?",
      l.productId,
    );
    if (!p) throw new UserError(`${label}: product not found.`);
    if (!p.active) throw new UserError(`${label}: ${p.name} is inactive.`);
    if (!Number.isInteger(l.qty) || l.qty <= 0 || l.qty > 100000) throw new UserError(`${label}: quantity must be a whole number of 1 or more.`);

    let unitId: number | null = null;
    if (p.serialized) {
      if (l.qty !== 1) throw new UserError(`${label}: ${p.name} is serialized - add one line per machine (quantity 1).`);
      if (!l.machineUnitId) throw new UserError(`${label}: select the chassis / serial number of the machine.`);
      const u = get<{ id: number; product_id: number; status: string; chassis_no: string }>(
        db,
        "SELECT id, product_id, status, chassis_no FROM machine_units WHERE id = ?",
        l.machineUnitId,
      );
      if (!u || u.product_id !== p.id) throw new UserError(`${label}: the selected machine does not belong to ${p.name}.`);
      const usable = u.status === "in_stock" || (u.status === "reserved" && allowReserved.has(u.id));
      if (!usable) throw new UserError(`${label}: machine ${u.chassis_no} is not available (status: ${u.status}).`);
      if (seenUnits.has(u.id)) throw new UserError(`${label}: machine ${u.chassis_no} is added more than once.`);
      seenUnits.add(u.id);
      unitId = u.id;
    }

    const rate = assertPaise(l.rate ?? p.base_price, `${label}: rate`);
    const discount = assertPaise(l.discount ?? 0, `${label}: discount`);
    if (rate <= 0) throw new UserError(`${label}: rate must be greater than 0.`, { lines: `${label}: rate must be greater than 0` });
    if (discount > l.qty * rate) throw new UserError(`${label}: discount cannot exceed the line amount.`);
    if (opts.actorRole && !can(opts.actorRole, "catalog.edit") && (l.qty * rate - discount) * 100 < p.base_price * l.qty * (100 - MAX_DISCOUNT_PCT_STAFF)) {
      throw new UserError(
        `${label}: ${p.name} cannot be sold more than ${MAX_DISCOUNT_PCT_STAFF}% below its price of ${formatINR(p.base_price)}. Ask a manager to approve a larger discount.`,
        { lines: `${label}: discount above ${MAX_DISCOUNT_PCT_STAFF}% needs manager approval` },
      );
    }
    return {
      productId: p.id,
      machineUnitId: unitId,
      description: p.name,
      hsn: p.hsn,
      qty: l.qty,
      rate,
      discount,
      gstRate: p.gst_rate,
      serialized: p.serialized === 1,
    };
  });
}

function priceDoc(db: DB, customerState: string | null, lines: ResolvedLine[]) {
  return computeDoc(lines, customerState, getDealerState(db));
}

function insertItems(
  db: DB,
  table: ItemTable,
  fk: ItemFk,
  parentId: number,
  lines: ResolvedLine[],
  totals: ReturnType<typeof computeDoc>,
) {
  const sql = `INSERT INTO ${table}(${fk}, product_id, machine_unit_id, description, hsn, qty, rate, gst_rate, taxable, cgst, sgst, igst, total) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`;
  lines.forEach((l, i) => {
    const t = totals.lines[i];
    run(db, sql, parentId, l.productId, l.machineUnitId, l.description, l.hsn, l.qty, l.rate, l.gstRate, t.taxable, t.cgst, t.sgst, t.igst, t.total);
  });
}

type StoredItem = {
  product_id: number | null;
  machine_unit_id: number | null;
  qty: number;
  rate: number;
  taxable: number;
};

/** Turn stored document items back into editable line inputs (discount is derived from taxable). */
export function itemsToLines(items: StoredItem[]): LineInput[] {
  return items.map((it) => {
    if (!it.product_id) throw new UserError("A line has no product and cannot be copied.");
    return {
      productId: it.product_id,
      machineUnitId: it.machine_unit_id,
      qty: it.qty,
      rate: it.rate,
      discount: impliedDiscount(it.qty, it.rate, it.taxable),
    };
  });
}

type CustomerRow = { id: number; name: string; state: string | null; district: string | null };

function getCustomer(db: DB, id: number): CustomerRow {
  const c = get<CustomerRow>(db, "SELECT id, name, state, district FROM customers WHERE id = ?", id);
  if (!c) throw new UserError("Customer not found.", { customerId: "Select a customer" });
  return c;
}

// ---------------------------------------------------------------- Quotations

export type QuotationInput = {
  customerId: number;
  date?: string;
  validUntil?: string | null;
  status?: "draft" | "sent";
  lines: LineInput[];
  enquiryId?: number | null;
  userId?: number | null;
  /** Acting user's role, for the staff discount limit (see resolveLines). Server actions always pass it. */
  actorRole?: Role | null;
};

export function createQuotationCore(db: DB, input: QuotationInput): { id: number; no: string; total: number } {
  const customer = getCustomer(db, input.customerId);
  const date = assertDate(input.date ?? todayISO());
  const validUntil = input.validUntil ? assertDate(input.validUntil, "Valid until") : null;
  if (validUntil && validUntil < date) throw new UserError("Valid-until date cannot be before the quotation date.", { validUntil: "Before quotation date" });
  const lines = resolveLines(db, input.lines, { actorRole: input.actorRole });
  const totals = priceDoc(db, customer.state, lines);
  const no = nextNumber(db, "QT", Number(date.slice(0, 4)));
  const { lastInsertRowid: id } = run(
    db,
    `INSERT INTO quotations(no, customer_id, date, valid_until, status, is_igst, taxable, cgst, sgst, igst, total, created_by)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,
    no,
    customer.id,
    date,
    validUntil,
    input.status ?? "draft",
    totals.isIgst ? 1 : 0,
    totals.taxable,
    totals.cgst,
    totals.sgst,
    totals.igst,
    totals.total,
    input.userId ?? null,
  );
  insertItems(db, "quotation_items", "quotation_id", id, lines, totals);
  if (input.enquiryId) {
    run(
      db,
      "UPDATE enquiries SET status = 'quoted' WHERE id = ? AND customer_id = ? AND status IN ('new','contacted')",
      input.enquiryId,
      customer.id,
    );
  }
  return { id, no, total: totals.total };
}

/** Only drafts can be edited. Replaces all items and recomputes tax. */
export function updateQuotationCore(db: DB, id: number, input: Omit<QuotationInput, "enquiryId">): { id: number; no: string; total: number } {
  const q = get<{ no: string; status: string }>(db, "SELECT no, status FROM quotations WHERE id = ?", id);
  if (!q) throw new UserError("Quotation not found.");
  if (q.status !== "draft") throw new UserError("Only draft quotations can be edited.");
  const customer = getCustomer(db, input.customerId);
  const date = assertDate(input.date ?? todayISO());
  const validUntil = input.validUntil ? assertDate(input.validUntil, "Valid until") : null;
  if (validUntil && validUntil < date) throw new UserError("Valid-until date cannot be before the quotation date.", { validUntil: "Before quotation date" });
  const lines = resolveLines(db, input.lines, { actorRole: input.actorRole });
  const totals = priceDoc(db, customer.state, lines);
  run(
    db,
    `UPDATE quotations SET customer_id = ?, date = ?, valid_until = ?, status = ?, is_igst = ?, taxable = ?, cgst = ?, sgst = ?, igst = ?, total = ? WHERE id = ?`,
    customer.id,
    date,
    validUntil,
    input.status ?? "draft",
    totals.isIgst ? 1 : 0,
    totals.taxable,
    totals.cgst,
    totals.sgst,
    totals.igst,
    totals.total,
    id,
  );
  run(db, "DELETE FROM quotation_items WHERE quotation_id = ?", id);
  insertItems(db, "quotation_items", "quotation_id", id, lines, totals);
  return { id, no: q.no, total: totals.total };
}

const QUOTATION_TRANSITIONS: Record<string, string[]> = {
  draft: ["sent", "accepted", "rejected"],
  sent: ["accepted", "rejected"],
  accepted: ["rejected"],
};

export function setQuotationStatusCore(db: DB, id: number, status: "sent" | "accepted" | "rejected"): { no: string; from: string } {
  const q = get<{ no: string; status: string }>(db, "SELECT no, status FROM quotations WHERE id = ?", id);
  if (!q) throw new UserError("Quotation not found.");
  if (!QUOTATION_TRANSITIONS[q.status]?.includes(status)) {
    throw new UserError(`A ${q.status} quotation cannot be marked ${status}.`);
  }
  run(db, "UPDATE quotations SET status = ? WHERE id = ?", status, id);
  return { no: q.no, from: q.status };
}

// -------------------------------------------------------------- Sales orders

export function convertQuotationToOrderCore(db: DB, quotationId: number, userId?: number | null): { id: number; no: string } {
  const q = get<{
    id: number; no: string; customer_id: number; status: string; taxable: number; cgst: number; sgst: number; igst: number; total: number;
  }>(db, "SELECT id, no, customer_id, status, taxable, cgst, sgst, igst, total FROM quotations WHERE id = ?", quotationId);
  if (!q) throw new UserError("Quotation not found.");
  if (!["draft", "sent", "accepted"].includes(q.status)) throw new UserError(`A ${q.status} quotation cannot be converted to an order.`);
  if (get(db, "SELECT 1 AS x FROM sales_orders WHERE quotation_id = ? AND status <> 'cancelled'", quotationId)) {
    throw new UserError("This quotation already has a sales order.");
  }
  const date = todayISO();
  const no = nextNumber(db, "SO", Number(date.slice(0, 4)));
  const { lastInsertRowid: id } = run(
    db,
    `INSERT INTO sales_orders(no, customer_id, quotation_id, date, status, taxable, cgst, sgst, igst, total, created_by)
     VALUES(?,?,?,?,'draft',?,?,?,?,?,?)`,
    no,
    q.customer_id,
    q.id,
    date,
    q.taxable,
    q.cgst,
    q.sgst,
    q.igst,
    q.total,
    userId ?? null,
  );
  run(
    db,
    `INSERT INTO sales_order_items(sales_order_id, product_id, machine_unit_id, description, hsn, qty, rate, gst_rate, taxable, cgst, sgst, igst, total)
     SELECT ?, product_id, machine_unit_id, description, hsn, qty, rate, gst_rate, taxable, cgst, sgst, igst, total
     FROM quotation_items WHERE quotation_id = ? ORDER BY id`,
    id,
    q.id,
  );
  run(db, "UPDATE quotations SET status = 'converted' WHERE id = ?", q.id);
  return { id, no };
}

/** Draft -> confirmed. Reserves the machine units on the order (they must be in stock). */
export function confirmOrderCore(db: DB, orderId: number): { no: string; reserved: number } {
  const o = get<{ no: string; status: string }>(db, "SELECT no, status FROM sales_orders WHERE id = ?", orderId);
  if (!o) throw new UserError("Sales order not found.");
  if (o.status !== "draft") throw new UserError(`A ${o.status} order cannot be confirmed.`);
  const units = all<{ machine_unit_id: number }>(
    db,
    "SELECT machine_unit_id FROM sales_order_items WHERE sales_order_id = ? AND machine_unit_id IS NOT NULL",
    orderId,
  );
  for (const { machine_unit_id } of units) {
    const u = get<{ chassis_no: string; status: string }>(db, "SELECT chassis_no, status FROM machine_units WHERE id = ?", machine_unit_id);
    if (!u) throw new UserError("A machine on this order no longer exists.");
    if (u.status !== "in_stock") {
      throw new UserError(`Machine ${u.chassis_no} is no longer available (status: ${u.status}). Create a new quotation with another unit.`);
    }
    run(db, "UPDATE machine_units SET status = 'reserved' WHERE id = ?", machine_unit_id);
  }
  run(db, "UPDATE sales_orders SET status = 'confirmed' WHERE id = ?", orderId);
  return { no: o.no, reserved: units.length };
}

export function cancelOrderCore(db: DB, orderId: number): { no: string } {
  const o = get<{ no: string; status: string; quotation_id: number | null }>(db, "SELECT no, status, quotation_id FROM sales_orders WHERE id = ?", orderId);
  if (!o) throw new UserError("Sales order not found.");
  if (o.status !== "draft" && o.status !== "confirmed") throw new UserError(`A ${o.status} order cannot be cancelled.`);
  if (o.status === "confirmed") {
    run(
      db,
      `UPDATE machine_units SET status = 'in_stock'
       WHERE status = 'reserved' AND id IN (SELECT machine_unit_id FROM sales_order_items WHERE sales_order_id = ? AND machine_unit_id IS NOT NULL)`,
      orderId,
    );
  }
  run(db, "UPDATE sales_orders SET status = 'cancelled' WHERE id = ?", orderId);
  if (o.quotation_id) run(db, "UPDATE quotations SET status = 'accepted' WHERE id = ? AND status = 'converted'", o.quotation_id);
  return { no: o.no };
}

// ------------------------------------------------------------------ Invoices

export type InvoiceInput = {
  customerId: number;
  date?: string;
  lines: LineInput[];
  saleType?: SaleType;
  financeProvider?: string | null;
  /** paise: portion financed by a lender */
  loanAmount?: number;
  subsidyScheme?: string | null;
  /** paise */
  subsidyAmount?: number;
  quotationId?: number | null;
  orderId?: number | null;
  enquiryId?: number | null;
  userId?: number | null;
  /** Acting user's role, for the staff discount limit (see resolveLines). Server actions always pass it. */
  actorRole?: Role | null;
};

function markEnquiryWon(db: DB, customerId: number, productIds: number[], enquiryId: number | null | undefined, viaChain: boolean): number | null {
  if (enquiryId) {
    const r = run(db, "UPDATE enquiries SET status = 'won' WHERE id = ? AND customer_id = ? AND status <> 'won'", enquiryId, customerId);
    if (r.changes) return enquiryId;
  }
  if (!viaChain || !productIds.length) return null;
  // The schema has no enquiry link on quotations/orders: match the customer's latest open enquiry for one of the sold products.
  const marks = productIds.map(() => "?").join(",");
  const e = get<{ id: number }>(
    db,
    `SELECT id FROM enquiries WHERE customer_id = ? AND status IN ('new','contacted','quoted') AND (product_id IS NULL OR product_id IN (${marks})) ORDER BY id DESC LIMIT 1`,
    customerId,
    ...productIds,
  );
  if (!e) return null;
  run(db, "UPDATE enquiries SET status = 'won' WHERE id = ?", e.id);
  return e.id;
}

/**
 * Creates an invoice with items, moves stock / sells machine units, links the order and marks the enquiry won.
 * Must run inside a transaction (defineAction provides one). Throws UserError (rolls back) on any problem.
 */
export function createInvoiceCore(db: DB, input: InvoiceInput): { id: number; no: string; total: number; isIgst: boolean; enquiryWon: number | null } {
  const customer = getCustomer(db, input.customerId);
  const date = assertDate(input.date ?? todayISO());

  let quotationId = input.quotationId ?? null;
  let orderUnitIds: number[] = [];
  if (input.orderId) {
    const o = get<{ status: string; customer_id: number; quotation_id: number | null }>(
      db,
      "SELECT status, customer_id, quotation_id FROM sales_orders WHERE id = ?",
      input.orderId,
    );
    if (!o) throw new UserError("Sales order not found.");
    if (o.status === "invoiced") throw new UserError("This order has already been invoiced.");
    if (o.status !== "confirmed") throw new UserError("Confirm the sales order before generating an invoice.");
    if (o.customer_id !== customer.id) throw new UserError("The customer does not match the sales order.");
    quotationId = o.quotation_id ?? quotationId;
    orderUnitIds = all<{ machine_unit_id: number }>(
      db,
      "SELECT machine_unit_id FROM sales_order_items WHERE sales_order_id = ? AND machine_unit_id IS NOT NULL",
      input.orderId,
    ).map((r) => r.machine_unit_id);
  }

  const lines = resolveLines(db, input.lines, { allowReservedUnitIds: orderUnitIds, actorRole: input.actorRole });
  const totals = priceDoc(db, customer.state, lines);

  const saleType = input.saleType ?? "cash";
  if (!SALE_TYPES.includes(saleType)) throw new UserError("Invalid sale type.");
  const financeProvider = saleType === "finance" ? (input.financeProvider?.trim() || null) : null;
  const loanAmount = saleType === "finance" ? assertPaise(input.loanAmount ?? 0, "Loan amount") : 0;
  if (saleType === "finance" && !financeProvider) throw new UserError("Enter the finance provider.", { financeProvider: "Required for finance sales" });
  if (loanAmount > totals.total) throw new UserError("Loan amount cannot exceed the invoice total.", { loanAmount: "More than invoice total" });
  const subsidyAmount = assertPaise(input.subsidyAmount ?? 0, "Subsidy amount");
  const subsidyScheme = input.subsidyScheme?.trim() || null;
  if (subsidyAmount > totals.total) throw new UserError("Subsidy cannot exceed the invoice total.", { subsidyAmount: "More than invoice total" });
  if (loanAmount + subsidyAmount > totals.total) {
    throw new UserError("Loan amount plus subsidy cannot exceed the invoice total.", { loanAmount: "Loan + subsidy more than invoice total" });
  }

  const no = nextNumber(db, "INV", Number(date.slice(0, 4)));
  const { lastInsertRowid: id } = run(
    db,
    `INSERT INTO invoices(no, customer_id, quotation_id, sales_order_id, date, is_igst, taxable, cgst, sgst, igst, total, paid, status,
       delivery_status, created_by, sale_type, finance_provider, loan_amount, subsidy_scheme, subsidy_amount, district)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,0,'unpaid','pending',?,?,?,?,?,?,?)`,
    no,
    customer.id,
    quotationId,
    input.orderId ?? null,
    date,
    totals.isIgst ? 1 : 0,
    totals.taxable,
    totals.cgst,
    totals.sgst,
    totals.igst,
    totals.total,
    input.userId ?? null,
    saleType,
    financeProvider,
    loanAmount,
    subsidyScheme,
    subsidyAmount,
    customer.district,
  );
  insertItems(db, "invoice_items", "invoice_id", id, lines, totals);

  // Sell units first, then take stock: both throw UserError if unavailable.
  for (const l of lines) {
    if (l.machineUnitId) markUnitSold(db, l.machineUnitId);
    moveStock(db, { productId: l.productId, qtyDelta: -l.qty, type: "sale", refType: "invoice", refId: id, userId: input.userId });
  }

  if (input.orderId) {
    // Any unit reserved by the order but not sold on the invoice goes back to stock.
    run(
      db,
      `UPDATE machine_units SET status = 'in_stock'
       WHERE status = 'reserved' AND id IN (SELECT machine_unit_id FROM sales_order_items WHERE sales_order_id = ? AND machine_unit_id IS NOT NULL)`,
      input.orderId,
    );
    run(db, "UPDATE sales_orders SET status = 'invoiced' WHERE id = ?", input.orderId);
  }

  const enquiryWon = markEnquiryWon(
    db,
    customer.id,
    [...new Set(lines.map((l) => l.productId))],
    input.enquiryId,
    Boolean(quotationId || input.orderId),
  );
  return { id, no, total: totals.total, isIgst: totals.isIgst, enquiryWon };
}

export type PaymentInput = {
  invoiceId: number;
  /** paise */
  amount: number;
  mode: PaymentMode;
  refNo?: string | null;
  date?: string;
  userId?: number | null;
};

export function recordPaymentCore(db: DB, input: PaymentInput): { id: number; invoiceNo: string; balance: number; status: string } {
  const inv = get<{ id: number; no: string; customer_id: number; total: number; paid: number; status: string }>(
    db,
    "SELECT id, no, customer_id, total, paid, status FROM invoices WHERE id = ?",
    input.invoiceId,
  );
  if (!inv) throw new UserError("Invoice not found.");
  if (inv.status === "cancelled") throw new UserError("Payments cannot be recorded on a cancelled invoice.");
  if (!PAYMENT_MODES.includes(input.mode)) throw new UserError("Invalid payment mode.", { mode: "Invalid mode" });
  if (!Number.isInteger(input.amount) || input.amount <= 0) throw new UserError("Enter an amount greater than zero.", { amount: "Must be more than 0" });
  const balance = inv.total - inv.paid;
  if (input.amount > balance) {
    throw new UserError(`Amount exceeds the balance due (${formatINR(balance)}).`, { amount: "More than balance due" });
  }
  const date = assertDate(input.date ?? todayISO(), "Payment date");
  const { lastInsertRowid: id } = run(
    db,
    "INSERT INTO payments(invoice_id, customer_id, amount, mode, ref_no, date, received_by) VALUES(?,?,?,?,?,?,?)",
    inv.id,
    inv.customer_id,
    input.amount,
    input.mode,
    input.refNo?.trim() || null,
    date,
    input.userId ?? null,
  );
  const paid = inv.paid + input.amount;
  const status = paymentStatusFor(inv.total, paid);
  run(db, "UPDATE invoices SET paid = ?, status = ? WHERE id = ?", paid, status, inv.id);
  return { id, invoiceNo: inv.no, balance: inv.total - paid, status };
}

/** Marks the invoice delivered and starts a warranty for every serialized machine on it. */
export function markDeliveredCore(db: DB, invoiceId: number, deliveryDate?: string): { invoiceNo: string; warranties: number } {
  const inv = get<{ no: string; status: string; delivery_status: string; date: string }>(
    db,
    "SELECT no, status, delivery_status, date FROM invoices WHERE id = ?",
    invoiceId,
  );
  if (!inv) throw new UserError("Invoice not found.");
  if (inv.status === "cancelled") throw new UserError("A cancelled invoice cannot be delivered.");
  if (inv.delivery_status === "delivered") throw new UserError("This invoice is already marked delivered.");
  const date = assertDate(deliveryDate ?? todayISO(), "Delivery date");
  if (date < inv.date) throw new UserError("Delivery date cannot be before the invoice date.", { date: "Before invoice date" });
  run(db, "UPDATE invoices SET delivery_status = 'delivered', delivery_date = ? WHERE id = ?", date, invoiceId);
  const units = all<{ machine_unit_id: number; warranty_months: number }>(
    db,
    `SELECT ii.machine_unit_id, p.warranty_months
     FROM invoice_items ii JOIN products p ON p.id = ii.product_id
     WHERE ii.invoice_id = ? AND ii.machine_unit_id IS NOT NULL`,
    invoiceId,
  );
  let warranties = 0;
  for (const u of units) {
    if (u.warranty_months <= 0) continue;
    if (get(db, "SELECT 1 AS x FROM warranties WHERE invoice_id = ? AND machine_unit_id = ?", invoiceId, u.machine_unit_id)) continue;
    run(
      db,
      "INSERT INTO warranties(machine_unit_id, invoice_id, start, end) VALUES(?,?,?,?)",
      u.machine_unit_id,
      invoiceId,
      date,
      addMonths(date, u.warranty_months),
    );
    warranties++;
  }
  return { invoiceNo: inv.no, warranties };
}

/** Cancels an unpaid, undelivered invoice: restores stock and machine units. Role gate is the caller's job. */
export function cancelInvoiceCore(db: DB, invoiceId: number, userId?: number | null): { invoiceNo: string } {
  const inv = get<{ no: string; status: string; paid: number; delivery_status: string; sales_order_id: number | null }>(
    db,
    "SELECT no, status, paid, delivery_status, sales_order_id FROM invoices WHERE id = ?",
    invoiceId,
  );
  if (!inv) throw new UserError("Invoice not found.");
  if (inv.status === "cancelled") throw new UserError("This invoice is already cancelled.");
  if (inv.paid > 0) throw new UserError("This invoice has payments recorded and cannot be cancelled.");
  if (inv.delivery_status === "delivered") throw new UserError("A delivered invoice cannot be cancelled. Use a sales return instead.");
  if (get(db, "SELECT 1 AS x FROM sales_returns WHERE invoice_id = ? LIMIT 1", invoiceId)) {
    throw new UserError("This invoice has sales returns recorded and cannot be cancelled; its stock is already partly restored.");
  }
  const items = all<{ product_id: number | null; machine_unit_id: number | null; qty: number }>(
    db,
    "SELECT product_id, machine_unit_id, qty FROM invoice_items WHERE invoice_id = ?",
    invoiceId,
  );
  for (const it of items) {
    if (it.machine_unit_id) releaseUnit(db, it.machine_unit_id);
    if (it.product_id) {
      moveStock(db, { productId: it.product_id, qtyDelta: it.qty, type: "return", refType: "invoice", refId: invoiceId, userId });
    }
  }
  run(db, "UPDATE invoices SET status = 'cancelled' WHERE id = ?", invoiceId);
  if (inv.sales_order_id) {
    // The order goes back to confirmed with its machines reserved again.
    run(db, "UPDATE sales_orders SET status = 'confirmed' WHERE id = ? AND status = 'invoiced'", inv.sales_order_id);
    run(
      db,
      `UPDATE machine_units SET status = 'reserved'
       WHERE status = 'in_stock' AND id IN (SELECT machine_unit_id FROM sales_order_items WHERE sales_order_id = ? AND machine_unit_id IS NOT NULL)`,
      inv.sales_order_id,
    );
  }
  return { invoiceNo: inv.no };
}
