import "server-only";
import { all, get, type DB } from "@/lib/db";
import { NOT_OK_SQL } from "./status";

export type RegisterFilters = {
  q?: string;
  categoryId?: number | null;
  kind?: "machine" | "part" | null;
  /** 'low' = low or critical */
  status?: "low" | "all";
};

export type RegisterRow = {
  id: number;
  sku: string;
  name: string;
  brand: string | null;
  category: string;
  kind: "machine" | "part";
  serialized: number;
  stock_qty: number;
  reorder_level: number;
  safety_stock: number;
  purchase_price: number;
  opening: number;
  purchases: number;
  sales: number;
  returns: number;
  transfers: number;
  adjustments: number;
  service_use: number;
};

const sum = (type: string) => `COALESCE(SUM(CASE WHEN m.type = '${type}' THEN m.qty_delta END), 0)`;

/**
 * Stock register derived from stock_movements. Columns: opening + purchases - sales + returns + adjustments - service_use = current.
 * `sales` and `service_use` are shown as positive outflow quantities. `transfers` = quantity moved between locations (net effect on total is 0).
 */
export function getStockRegister(db: DB, f: RegisterFilters = {}): RegisterRow[] {
  const where: string[] = ["p.active = 1"];
  const params: (string | number)[] = [];
  if (f.q?.trim()) {
    where.push("(p.name LIKE ? OR p.sku LIKE ? OR p.brand LIKE ? OR p.model LIKE ?)");
    const like = `%${f.q.trim()}%`;
    params.push(like, like, like, like);
  }
  if (f.categoryId) {
    where.push("p.category_id = ?");
    params.push(f.categoryId);
  }
  if (f.kind) {
    where.push("c.kind = ?");
    params.push(f.kind);
  }
  if (f.status === "low") where.push(NOT_OK_SQL);
  return all<RegisterRow>(
    db,
    `SELECT p.id, p.sku, p.name, p.brand, c.name AS category, c.kind, p.serialized, p.stock_qty, p.reorder_level, p.safety_stock,
            p.purchase_price,
            ${sum("opening")} AS opening,
            ${sum("purchase")} AS purchases,
            -${sum("sale")} AS sales,
            ${sum("return")} AS returns,
            COALESCE(SUM(CASE WHEN m.type = 'transfer' AND m.qty_delta > 0 THEN m.qty_delta END), 0) AS transfers,
            ${sum("adjustment")} AS adjustments,
            -${sum("service_use")} AS service_use
       FROM products p
       JOIN categories c ON c.id = p.category_id
       LEFT JOIN stock_movements m ON m.product_id = p.id
      WHERE ${where.join(" AND ")}
      GROUP BY p.id
      ORDER BY c.kind, c.name, p.name`,
    ...params,
  );
}

export type LedgerRow = {
  id: number;
  at: string;
  type: string;
  qty_delta: number;
  balance: number;
  ref_type: string | null;
  ref_id: number | null;
  user_name: string | null;
  /** adjustment reason, transfer route or return reason */
  note: string | null;
};

/** Movement ledger for one product, oldest first, with a running balance. */
export function getLedger(db: DB, productId: number): LedgerRow[] {
  const rows = all<Omit<LedgerRow, "balance">>(
    db,
    `SELECT m.id, m.at, m.type, m.qty_delta, m.ref_type, m.ref_id, u.name AS user_name,
            COALESCE(
              (SELECT json_extract(a.detail, '$.reason') FROM audit_log a
                WHERE a.entity = 'stock_movement' AND a.entity_id = CAST(m.id AS TEXT) AND a.action = 'stock.adjust' LIMIT 1),
              (SELECT t.from_location || ' -> ' || t.to_location FROM stock_transfers t WHERE m.ref_type = 'stock_transfer' AND t.id = m.ref_id),
              (SELECT r.reason FROM sales_returns r WHERE m.ref_type = 'sales_return' AND r.id = m.ref_id)
            ) AS note
       FROM stock_movements m
       LEFT JOIN users u ON u.id = m.user_id
      WHERE m.product_id = ?
      ORDER BY m.id`,
    productId,
  );
  let bal = 0;
  return rows.map((r) => ({ ...r, balance: (bal += r.qty_delta) }));
}

export type LowStockRow = {
  id: number;
  sku: string;
  name: string;
  category: string;
  kind: "machine" | "part";
  stock_qty: number;
  reorder_level: number;
  safety_stock: number;
  lead_time_days: number;
  supplier: string | null;
};

export function getLowStock(db: DB): LowStockRow[] {
  return all<LowStockRow>(
    db,
    `SELECT p.id, p.sku, p.name, c.name AS category, c.kind, p.stock_qty, p.reorder_level, p.safety_stock, p.lead_time_days,
            s.name AS supplier
       FROM products p
       JOIN categories c ON c.id = p.category_id
       LEFT JOIN suppliers s ON s.id = p.supplier_id
      WHERE p.active = 1 AND ${NOT_OK_SQL}
      ORDER BY (p.stock_qty - p.reorder_level), p.name`,
  );
}

export type ProductOption = { id: number; sku: string; name: string; stock_qty: number; serialized: number };

export function getProductOptions(db: DB): ProductOption[] {
  return all<ProductOption>(db, "SELECT id, sku, name, stock_qty, serialized FROM products WHERE active = 1 ORDER BY name");
}

export type MovementListRow = {
  id: number;
  at: string;
  product_id: number;
  sku: string;
  product: string;
  qty_delta: number;
  user_name: string | null;
  reason: string | null;
};

export function getRecentAdjustments(db: DB, limit = 25): MovementListRow[] {
  return all<MovementListRow>(
    db,
    `SELECT m.id, m.at, m.product_id, p.sku, p.name AS product, m.qty_delta, u.name AS user_name,
            (SELECT json_extract(a.detail, '$.reason') FROM audit_log a
              WHERE a.entity = 'stock_movement' AND a.entity_id = CAST(m.id AS TEXT) AND a.action = 'stock.adjust' LIMIT 1) AS reason
       FROM stock_movements m
       JOIN products p ON p.id = m.product_id
       LEFT JOIN users u ON u.id = m.user_id
      WHERE m.type = 'adjustment' AND m.ref_type = 'manual_adjustment'
      ORDER BY m.id DESC LIMIT ?`,
    limit,
  );
}

export type TransferListRow = {
  id: number;
  date: string;
  sku: string;
  product: string;
  qty: number;
  from_location: string;
  to_location: string;
  user_name: string | null;
};

export function getRecentTransfers(db: DB, limit = 25): TransferListRow[] {
  return all<TransferListRow>(
    db,
    `SELECT t.id, t.date, p.sku, p.name AS product, t.qty, t.from_location, t.to_location, u.name AS user_name
       FROM stock_transfers t
       JOIN products p ON p.id = t.product_id
       LEFT JOIN users u ON u.id = t.user_id
      ORDER BY t.id DESC LIMIT ?`,
    limit,
  );
}

export type ReturnListRow = {
  id: number;
  date: string;
  invoice_no: string;
  sku: string;
  product: string;
  qty: number;
  reason: string | null;
};

export function getRecentReturns(db: DB, limit = 25): ReturnListRow[] {
  return all<ReturnListRow>(
    db,
    `SELECT r.id, r.date, i.no AS invoice_no, p.sku, p.name AS product, r.qty, r.reason
       FROM sales_returns r
       JOIN invoices i ON i.id = r.invoice_id
       JOIN products p ON p.id = r.product_id
      ORDER BY r.id DESC LIMIT ?`,
    limit,
  );
}

export type ReturnableLine = {
  product_id: number;
  sku: string;
  name: string;
  serialized: number;
  machine_unit_id: number | null;
  chassis_no: string | null;
  sold: number;
  returned: number;
  /** quantity that can still be returned from this line */
  returnable: number;
};

export type InvoiceForReturn = {
  id: number;
  no: string;
  date: string;
  status: string;
  customer: string;
};

export function findInvoiceByNo(db: DB, no: string): InvoiceForReturn | undefined {
  return get<InvoiceForReturn>(
    db,
    `SELECT i.id, i.no, i.date, i.status, c.name AS customer
       FROM invoices i JOIN customers c ON c.id = i.customer_id
      WHERE i.no = ? COLLATE NOCASE`,
    no.trim(),
  );
}

/**
 * Lines of an invoice that can come back. Non-serialized products are aggregated per product; serialized ones are one row per machine unit
 * (returnable only while the unit is 'sold' and this invoice is its latest sale).
 */
export function getReturnableLines(db: DB, invoiceId: number): ReturnableLine[] {
  const items = all<{
    id: number;
    product_id: number;
    sku: string;
    name: string;
    serialized: number;
    machine_unit_id: number | null;
    chassis_no: string | null;
    unit_status: string | null;
    qty: number;
    later_sale: number;
  }>(
    db,
    `SELECT ii.id, ii.product_id, p.sku, p.name, p.serialized, ii.machine_unit_id, mu.chassis_no, mu.status AS unit_status, ii.qty,
            (SELECT COUNT(*) FROM invoice_items x
               WHERE x.machine_unit_id = ii.machine_unit_id AND ii.machine_unit_id IS NOT NULL AND x.id > ii.id
                 AND (SELECT status FROM invoices WHERE id = x.invoice_id) <> 'cancelled') AS later_sale
       FROM invoice_items ii
       JOIN products p ON p.id = ii.product_id
       LEFT JOIN machine_units mu ON mu.id = ii.machine_unit_id
      WHERE ii.invoice_id = ? AND ii.product_id IS NOT NULL
      ORDER BY ii.id`,
    invoiceId,
  );
  const returnedByProduct = new Map(
    all<{ product_id: number; n: number }>(
      db,
      "SELECT product_id, SUM(qty) AS n FROM sales_returns WHERE invoice_id = ? GROUP BY product_id",
      invoiceId,
    ).map((r) => [r.product_id, r.n]),
  );
  const out: ReturnableLine[] = [];
  const byProduct = new Map<number, ReturnableLine>();
  for (const it of items) {
    if (it.serialized || it.machine_unit_id) {
      const canReturn = it.unit_status === "sold" && it.later_sale === 0 ? 1 : 0;
      out.push({
        product_id: it.product_id,
        sku: it.sku,
        name: it.name,
        serialized: 1,
        machine_unit_id: it.machine_unit_id,
        chassis_no: it.chassis_no,
        sold: 1,
        returned: canReturn ? 0 : 1,
        returnable: canReturn,
      });
      continue;
    }
    const returned = returnedByProduct.get(it.product_id) ?? 0;
    const line = byProduct.get(it.product_id);
    if (line) {
      line.sold += it.qty;
      line.returnable = Math.max(0, line.sold - line.returned);
    } else {
      const l: ReturnableLine = {
        product_id: it.product_id,
        sku: it.sku,
        name: it.name,
        serialized: 0,
        machine_unit_id: null,
        chassis_no: null,
        sold: it.qty,
        returned,
        returnable: Math.max(0, it.qty - returned),
      };
      byProduct.set(it.product_id, l);
      out.push(l);
    }
  }
  return out;
}
