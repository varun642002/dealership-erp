import "server-only";
import { all, get, type DB, type SqlValue } from "@/lib/db";
import { getDealerState, getSettings } from "@/lib/settings";

/** Read helpers for the sales pages. None of these select purchase_price / unit cost / profit. */

export const PAGE_SIZE = 25;

export type Paged<T> = { rows: T[]; total: number; page: number; pageSize: number };

function pageArgs(page?: number, pageSize = PAGE_SIZE) {
  const p = Math.max(1, Math.floor(page || 1));
  return { page: p, pageSize, offset: (p - 1) * pageSize };
}

function like(q: string): string {
  return `%${q.replace(/[\\%_]/g, (m) => "\\" + m)}%`;
}

// ------------------------------------------------------------------- items

export type DocItem = {
  id: number;
  product_id: number | null;
  machine_unit_id: number | null;
  description: string;
  hsn: string | null;
  qty: number;
  rate: number;
  gst_rate: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
  sku: string | null;
  chassis_no: string | null;
  engine_no: string | null;
  serial_no: string | null;
  mfg_year: number | null;
  warranty_start?: string | null;
  warranty_end?: string | null;
};

function loadItems(db: DB, table: "quotation_items" | "sales_order_items" | "invoice_items", fk: string, id: number): DocItem[] {
  const warranty = table === "invoice_items";
  return all<DocItem>(
    db,
    `SELECT it.id, it.product_id, it.machine_unit_id, it.description, it.hsn, it.qty, it.rate, it.gst_rate, it.taxable, it.cgst, it.sgst, it.igst, it.total,
            p.sku, mu.chassis_no, mu.engine_no, mu.serial_no, mu.mfg_year
            ${warranty ? ", w.start AS warranty_start, w.end AS warranty_end" : ""}
     FROM ${table} it
     LEFT JOIN products p ON p.id = it.product_id
     LEFT JOIN machine_units mu ON mu.id = it.machine_unit_id
     ${warranty ? "LEFT JOIN warranties w ON w.invoice_id = it.invoice_id AND w.machine_unit_id = it.machine_unit_id" : ""}
     WHERE it.${fk} = ? ORDER BY it.id`,
    id,
  );
}

const CUSTOMER_COLS = `c.name AS customer_name, c.phone AS customer_phone, c.gstin AS customer_gstin, c.village AS customer_village,
  c.district AS customer_district, c.state AS customer_state, c.email AS customer_email`;

// -------------------------------------------------------------- quotations

export type QuotationRow = {
  id: number;
  no: string;
  customer_id: number;
  customer_name: string;
  customer_phone: string;
  date: string;
  valid_until: string | null;
  status: string;
  is_igst: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
};

export function listQuotations(db: DB, f: { q?: string; status?: string; page?: number }): Paged<QuotationRow> {
  const where: string[] = [];
  const params: SqlValue[] = [];
  if (f.status) {
    where.push("q.status = ?");
    params.push(f.status);
  }
  if (f.q) {
    where.push("(q.no LIKE ? ESCAPE '\\' OR c.name LIKE ? ESCAPE '\\' OR c.phone LIKE ? ESCAPE '\\')");
    params.push(like(f.q), like(f.q), like(f.q));
  }
  const w = where.length ? "WHERE " + where.join(" AND ") : "";
  const { page, pageSize, offset } = pageArgs(f.page);
  const total = get<{ n: number }>(db, `SELECT COUNT(*) AS n FROM quotations q JOIN customers c ON c.id = q.customer_id ${w}`, ...params)?.n ?? 0;
  const rows = all<QuotationRow>(
    db,
    `SELECT q.id, q.no, q.customer_id, c.name AS customer_name, c.phone AS customer_phone, q.date, q.valid_until, q.status, q.is_igst,
            q.taxable, q.cgst, q.sgst, q.igst, q.total
     FROM quotations q JOIN customers c ON c.id = q.customer_id ${w}
     ORDER BY q.date DESC, q.id DESC LIMIT ? OFFSET ?`,
    ...params,
    pageSize,
    offset,
  );
  return { rows, total, page, pageSize };
}

export type QuotationDetail = QuotationRow & {
  customer_gstin: string | null;
  customer_village: string | null;
  customer_district: string | null;
  customer_state: string | null;
  customer_email: string | null;
  created_by_name: string | null;
  items: DocItem[];
  order: { id: number; no: string; status: string } | null;
};

export function getQuotationById(db: DB, id: number): QuotationDetail | null {
  const q = get<Omit<QuotationDetail, "items" | "order">>(
    db,
    `SELECT q.id, q.no, q.customer_id, q.date, q.valid_until, q.status, q.is_igst, q.taxable, q.cgst, q.sgst, q.igst, q.total,
            ${CUSTOMER_COLS}, u.name AS created_by_name
     FROM quotations q JOIN customers c ON c.id = q.customer_id LEFT JOIN users u ON u.id = q.created_by WHERE q.id = ?`,
    id,
  );
  if (!q) return null;
  const order = get<{ id: number; no: string; status: string }>(
    db,
    "SELECT id, no, status FROM sales_orders WHERE quotation_id = ? AND status <> 'cancelled' ORDER BY id DESC LIMIT 1",
    id,
  );
  return { ...q, items: loadItems(db, "quotation_items", "quotation_id", id), order: order ?? null };
}

// ------------------------------------------------------------------ orders

export type OrderRow = {
  id: number;
  no: string;
  customer_id: number;
  customer_name: string;
  customer_phone: string;
  quotation_id: number | null;
  quotation_no: string | null;
  date: string;
  status: string;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
};

export function listOrders(db: DB, f: { q?: string; status?: string; page?: number }): Paged<OrderRow> {
  const where: string[] = [];
  const params: SqlValue[] = [];
  if (f.status) {
    where.push("o.status = ?");
    params.push(f.status);
  }
  if (f.q) {
    where.push("(o.no LIKE ? ESCAPE '\\' OR c.name LIKE ? ESCAPE '\\' OR c.phone LIKE ? ESCAPE '\\')");
    params.push(like(f.q), like(f.q), like(f.q));
  }
  const w = where.length ? "WHERE " + where.join(" AND ") : "";
  const { page, pageSize, offset } = pageArgs(f.page);
  const total = get<{ n: number }>(db, `SELECT COUNT(*) AS n FROM sales_orders o JOIN customers c ON c.id = o.customer_id ${w}`, ...params)?.n ?? 0;
  const rows = all<OrderRow>(
    db,
    `SELECT o.id, o.no, o.customer_id, c.name AS customer_name, c.phone AS customer_phone, o.quotation_id, q.no AS quotation_no, o.date,
            o.status, o.taxable, o.cgst, o.sgst, o.igst, o.total
     FROM sales_orders o JOIN customers c ON c.id = o.customer_id LEFT JOIN quotations q ON q.id = o.quotation_id ${w}
     ORDER BY o.date DESC, o.id DESC LIMIT ? OFFSET ?`,
    ...params,
    pageSize,
    offset,
  );
  return { rows, total, page, pageSize };
}

export type OrderDetail = OrderRow & {
  customer_gstin: string | null;
  customer_village: string | null;
  customer_district: string | null;
  customer_state: string | null;
  customer_email: string | null;
  created_by_name: string | null;
  items: DocItem[];
  invoice: { id: number; no: string; status: string } | null;
};

export function getOrderById(db: DB, id: number): OrderDetail | null {
  const o = get<Omit<OrderDetail, "items" | "invoice">>(
    db,
    `SELECT o.id, o.no, o.customer_id, o.quotation_id, qt.no AS quotation_no, o.date, o.status, o.taxable, o.cgst, o.sgst, o.igst, o.total,
            ${CUSTOMER_COLS}, u.name AS created_by_name
     FROM sales_orders o JOIN customers c ON c.id = o.customer_id LEFT JOIN quotations qt ON qt.id = o.quotation_id
     LEFT JOIN users u ON u.id = o.created_by WHERE o.id = ?`,
    id,
  );
  if (!o) return null;
  const invoice = get<{ id: number; no: string; status: string }>(
    db,
    "SELECT id, no, status FROM invoices WHERE sales_order_id = ? AND status <> 'cancelled' ORDER BY id DESC LIMIT 1",
    id,
  );
  return { ...o, items: loadItems(db, "sales_order_items", "sales_order_id", id), invoice: invoice ?? null };
}

// ---------------------------------------------------------------- invoices

export type InvoiceRow = {
  id: number;
  no: string;
  customer_id: number;
  customer_name: string;
  customer_phone: string;
  date: string;
  is_igst: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
  paid: number;
  status: string;
  delivery_status: string;
  delivery_date: string | null;
  sale_type: string;
  finance_provider: string | null;
  loan_amount: number;
  subsidy_scheme: string | null;
  subsidy_amount: number;
  district: string | null;
  quotation_id: number | null;
  sales_order_id: number | null;
};

export type InvoiceFilters = {
  q?: string;
  status?: string;
  customerId?: number;
  from?: string;
  to?: string;
  delivery?: string;
  page?: number;
  pageSize?: number;
};

function invoiceWhere(f: InvoiceFilters): { w: string; params: SqlValue[] } {
  const where: string[] = [];
  const params: SqlValue[] = [];
  if (f.status) {
    where.push("i.status = ?");
    params.push(f.status);
  }
  if (f.delivery) {
    where.push("i.delivery_status = ?");
    params.push(f.delivery);
  }
  if (f.customerId) {
    where.push("i.customer_id = ?");
    params.push(f.customerId);
  }
  if (f.from) {
    where.push("i.date >= ?");
    params.push(f.from);
  }
  if (f.to) {
    where.push("i.date <= ?");
    params.push(f.to);
  }
  if (f.q) {
    where.push("(i.no LIKE ? ESCAPE '\\' OR c.name LIKE ? ESCAPE '\\' OR c.phone LIKE ? ESCAPE '\\')");
    params.push(like(f.q), like(f.q), like(f.q));
  }
  return { w: where.length ? "WHERE " + where.join(" AND ") : "", params };
}

const INVOICE_COLS = `i.id, i.no, i.customer_id, c.name AS customer_name, c.phone AS customer_phone, i.date, i.is_igst, i.taxable, i.cgst, i.sgst,
  i.igst, i.total, i.paid, i.status, i.delivery_status, i.delivery_date, i.sale_type, i.finance_provider, i.loan_amount, i.subsidy_scheme,
  i.subsidy_amount, i.district, i.quotation_id, i.sales_order_id`;

export function listInvoices(db: DB, f: InvoiceFilters): Paged<InvoiceRow> & { sumTotal: number; sumPaid: number } {
  const { w, params } = invoiceWhere(f);
  const { page, pageSize, offset } = pageArgs(f.page, f.pageSize);
  const agg = get<{ n: number; t: number; p: number }>(
    db,
    `SELECT COUNT(*) AS n,
            COALESCE(SUM(CASE WHEN i.status <> 'cancelled' THEN i.total END), 0) AS t,
            COALESCE(SUM(CASE WHEN i.status <> 'cancelled' THEN i.paid END), 0) AS p
     FROM invoices i JOIN customers c ON c.id = i.customer_id ${w}`,
    ...params,
  );
  const rows = all<InvoiceRow>(
    db,
    `SELECT ${INVOICE_COLS} FROM invoices i JOIN customers c ON c.id = i.customer_id ${w}
     ORDER BY i.date DESC, i.id DESC LIMIT ? OFFSET ?`,
    ...params,
    pageSize,
    offset,
  );
  return { rows, total: agg?.n ?? 0, page, pageSize, sumTotal: agg?.t ?? 0, sumPaid: agg?.p ?? 0 };
}

export type PaymentRow = {
  id: number;
  invoice_id: number;
  invoice_no: string;
  customer_id: number;
  customer_name: string;
  amount: number;
  mode: string;
  ref_no: string | null;
  date: string;
  received_by_name: string | null;
};

export type InvoiceDetail = InvoiceRow & {
  customer_gstin: string | null;
  customer_village: string | null;
  customer_district: string | null;
  customer_state: string | null;
  customer_email: string | null;
  created_by_name: string | null;
  quotation_no: string | null;
  order_no: string | null;
  balance: number;
  items: DocItem[];
  payments: PaymentRow[];
};

export function getInvoiceById(db: DB, id: number): InvoiceDetail | null {
  const inv = get<Omit<InvoiceDetail, "items" | "payments" | "balance">>(
    db,
    `SELECT ${INVOICE_COLS}, c.gstin AS customer_gstin, c.village AS customer_village, c.district AS customer_district,
            c.state AS customer_state, c.email AS customer_email, u.name AS created_by_name, q.no AS quotation_no, o.no AS order_no
     FROM invoices i JOIN customers c ON c.id = i.customer_id LEFT JOIN users u ON u.id = i.created_by
     LEFT JOIN quotations q ON q.id = i.quotation_id LEFT JOIN sales_orders o ON o.id = i.sales_order_id
     WHERE i.id = ?`,
    id,
  );
  if (!inv) return null;
  const payments = all<PaymentRow>(
    db,
    `SELECT p.id, p.invoice_id, i.no AS invoice_no, p.customer_id, c.name AS customer_name, p.amount, p.mode, p.ref_no, p.date,
            u.name AS received_by_name
     FROM payments p JOIN invoices i ON i.id = p.invoice_id JOIN customers c ON c.id = p.customer_id LEFT JOIN users u ON u.id = p.received_by
     WHERE p.invoice_id = ? ORDER BY p.date, p.id`,
    id,
  );
  return {
    ...inv,
    balance: inv.status === "cancelled" ? 0 : inv.total - inv.paid,
    items: loadItems(db, "invoice_items", "invoice_id", id),
    payments,
  };
}

export type PaymentFilters = { q?: string; mode?: string; from?: string; to?: string; page?: number };

export function listPayments(db: DB, f: PaymentFilters): Paged<PaymentRow> & { sumAmount: number } {
  const where: string[] = [];
  const params: SqlValue[] = [];
  if (f.mode) {
    where.push("p.mode = ?");
    params.push(f.mode);
  }
  if (f.from) {
    where.push("p.date >= ?");
    params.push(f.from);
  }
  if (f.to) {
    where.push("p.date <= ?");
    params.push(f.to);
  }
  if (f.q) {
    where.push("(i.no LIKE ? ESCAPE '\\' OR c.name LIKE ? ESCAPE '\\' OR p.ref_no LIKE ? ESCAPE '\\')");
    params.push(like(f.q), like(f.q), like(f.q));
  }
  const w = where.length ? "WHERE " + where.join(" AND ") : "";
  const { page, pageSize, offset } = pageArgs(f.page);
  const from = "FROM payments p JOIN invoices i ON i.id = p.invoice_id JOIN customers c ON c.id = p.customer_id LEFT JOIN users u ON u.id = p.received_by";
  const agg = get<{ n: number; s: number }>(db, `SELECT COUNT(*) AS n, COALESCE(SUM(p.amount), 0) AS s ${from} ${w}`, ...params);
  const rows = all<PaymentRow>(
    db,
    `SELECT p.id, p.invoice_id, i.no AS invoice_no, p.customer_id, c.name AS customer_name, p.amount, p.mode, p.ref_no, p.date,
            u.name AS received_by_name
     ${from} ${w} ORDER BY p.date DESC, p.id DESC LIMIT ? OFFSET ?`,
    ...params,
    pageSize,
    offset,
  );
  return { rows, total: agg?.n ?? 0, page, pageSize, sumAmount: agg?.s ?? 0 };
}

export type OpenInvoice = { id: number; no: string; customer_name: string; total: number; paid: number; balance: number };

/** Invoices that can still take a payment, most recent first. */
export function listOpenInvoices(db: DB, limit = 500): OpenInvoice[] {
  return all<OpenInvoice>(
    db,
    `SELECT i.id, i.no, c.name AS customer_name, i.total, i.paid, i.total - i.paid AS balance
     FROM invoices i JOIN customers c ON c.id = i.customer_id
     WHERE i.status IN ('unpaid','partial') AND i.total > i.paid ORDER BY i.date DESC, i.id DESC LIMIT ?`,
    limit,
  );
}

// ------------------------------------------------------------ editor data

export type PickCustomer = { id: number; name: string; phone: string; village: string | null; state: string | null };
export type PickProduct = {
  id: number;
  sku: string;
  name: string;
  kind: "machine" | "part";
  serialized: number;
  base_price: number;
  gst_rate: number;
  hsn: string | null;
  stock_qty: number;
};
export type PickUnit = { id: number; product_id: number; chassis_no: string; engine_no: string | null; serial_no: string | null; status: string };

export type EditorData = {
  customers: PickCustomer[];
  products: PickProduct[];
  units: PickUnit[];
  dealerState: string;
};

/** Everything the line editor needs. `includeUnitIds` adds units that are reserved by the order being invoiced. */
export function getEditorData(db: DB, includeUnitIds: number[] = []): EditorData {
  const marks = includeUnitIds.map(() => "?").join(",");
  return {
    customers: all<PickCustomer>(db, "SELECT id, name, phone, village, state FROM customers ORDER BY name LIMIT 5000"),
    products: all<PickProduct>(
      db,
      `SELECT p.id, p.sku, p.name, c.kind, p.serialized, p.base_price, p.gst_rate, p.hsn, p.stock_qty
       FROM products p JOIN categories c ON c.id = p.category_id WHERE p.active = 1 ORDER BY c.kind, p.name`,
    ),
    units: all<PickUnit>(
      db,
      `SELECT id, product_id, chassis_no, engine_no, serial_no, status FROM machine_units
       WHERE status = 'in_stock' ${includeUnitIds.length ? `OR id IN (${marks})` : ""} ORDER BY chassis_no`,
      ...includeUnitIds,
    ),
    dealerState: getDealerState(db),
  };
}

export function getDealerProfile(db: DB) {
  const s = getSettings(db);
  return {
    name: s.dealer_name ?? "",
    state: s.dealer_state ?? "",
    gstin: s.dealer_gstin ?? "",
    address: s.dealer_address ?? "",
    phone: s.dealer_phone ?? "",
    email: s.dealer_email ?? "",
  };
}

export type DealerProfile = ReturnType<typeof getDealerProfile>;
