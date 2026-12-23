import "server-only";
import { all, type DB } from "@/lib/db";
import { addDays, todayISO } from "@/lib/dates";
import type { DateRange } from "@/lib/dashboard/range";
import { NOT_OK_SQL } from "@/lib/inventory/status";

export const SLOW_DAYS = 90;
export const DEAD_DAYS = 180;

export type StockFlowRow = {
  id: number;
  sku: string;
  name: string;
  category: string;
  kind: "machine" | "part";
  stock: number;
  purchasePrice: number;
  /** units sold in the last 90 days */
  sold90: number;
  /** units sold in the last 180 days */
  sold180: number;
  lastSale: string | null;
};

export type StockFlow = {
  fast: StockFlowRow[];
  slow: StockFlowRow[];
  dead: StockFlowRow[];
};

/**
 * Movement classes as of a date, from invoiced quantities (cancelled invoices excluded).
 * fast = sold in the last 90 days (most units first); slow = in stock, sold in the last 180 days but not the last 90;
 * dead = in stock and no sale in the last 180 days (including never sold).
 */
export function getStockFlow(db: DB, asOf: string = todayISO()): StockFlow {
  const d90 = addDays(asOf, -SLOW_DAYS);
  const d180 = addDays(asOf, -DEAD_DAYS);
  const rows = all<{
    id: number; sku: string; name: string; category: string; kind: "machine" | "part"; stock_qty: number;
    purchase_price: number; sold90: number; sold180: number; last_sale: string | null;
  }>(
    db,
    `SELECT p.id, p.sku, p.name, c.name AS category, c.kind, p.stock_qty, p.purchase_price,
            COALESCE(SUM(CASE WHEN i.date > ? AND i.date <= ? THEN ii.qty END), 0) AS sold90,
            COALESCE(SUM(CASE WHEN i.date > ? AND i.date <= ? THEN ii.qty END), 0) AS sold180,
            MAX(CASE WHEN i.date <= ? THEN i.date END) AS last_sale
       FROM products p
       JOIN categories c ON c.id = p.category_id
       LEFT JOIN invoice_items ii ON ii.product_id = p.id
       LEFT JOIN invoices i ON i.id = ii.invoice_id AND i.status <> 'cancelled'
      WHERE p.active = 1
      GROUP BY p.id`,
    d90,
    asOf,
    d180,
    asOf,
    asOf,
  );
  const mapped: StockFlowRow[] = rows.map((x) => ({
    id: x.id,
    sku: x.sku,
    name: x.name,
    category: x.category,
    kind: x.kind,
    stock: x.stock_qty,
    purchasePrice: x.purchase_price,
    sold90: x.sold90,
    sold180: x.sold180,
    lastSale: x.last_sale,
  }));
  return {
    fast: mapped.filter((x) => x.sold90 > 0).sort((a, b) => b.sold90 - a.sold90 || a.name.localeCompare(b.name)),
    slow: mapped.filter((x) => x.stock > 0 && x.sold90 === 0 && x.sold180 > 0).sort((a, b) => b.stock * b.purchasePrice - a.stock * a.purchasePrice),
    dead: mapped.filter((x) => x.stock > 0 && x.sold180 === 0).sort((a, b) => b.stock * b.purchasePrice - a.stock * a.purchasePrice),
  };
}

export type ValuationRow = {
  category: string;
  kind: string;
  products: number;
  units: number;
  /** at purchase price */
  costValue: number;
  /** at selling price (ex-GST base price) */
  retailValue: number;
};

export function stockValuation(db: DB): ValuationRow[] {
  return all<{ category: string; kind: string; products: number; units: number; cost_value: number; retail_value: number }>(
    db,
    `SELECT c.name AS category, c.kind, COUNT(*) AS products, COALESCE(SUM(p.stock_qty), 0) AS units,
            COALESCE(SUM(p.stock_qty * p.purchase_price), 0) AS cost_value, COALESCE(SUM(p.stock_qty * p.base_price), 0) AS retail_value
       FROM products p JOIN categories c ON c.id = p.category_id
      WHERE p.active = 1 GROUP BY c.id ORDER BY cost_value DESC, c.name`,
  ).map((x) => ({ category: x.category, kind: x.kind, products: x.products, units: x.units, costValue: x.cost_value, retailValue: x.retail_value }));
}

export type MovementSummaryRow = { type: string; movements: number; unitsIn: number; unitsOut: number; net: number };

export const MOVEMENT_LABELS: Record<string, string> = {
  opening: "Opening stock",
  purchase: "Purchases received",
  sale: "Sales",
  transfer: "Transfers",
  return: "Sales returns",
  adjustment: "Adjustments",
  service_use: "Used in service",
};

export function movementSummary(db: DB, r: DateRange): MovementSummaryRow[] {
  return all<{ type: string; n: number; units_in: number; units_out: number }>(
    db,
    `SELECT type, COUNT(*) AS n,
            COALESCE(SUM(CASE WHEN qty_delta > 0 THEN qty_delta END), 0) AS units_in,
            COALESCE(SUM(CASE WHEN qty_delta < 0 THEN -qty_delta END), 0) AS units_out
       FROM stock_movements WHERE date(at, 'localtime') >= ? AND date(at, 'localtime') <= ? GROUP BY type ORDER BY type`,
    r.from,
    r.to,
  ).map((x) => ({ type: x.type, movements: x.n, unitsIn: x.units_in, unitsOut: x.units_out, net: x.units_in - x.units_out }));
}

export type StockTotals = { products: number; units: number; costValue: number; retailValue: number; low: number };

export function stockTotals(db: DB): StockTotals {
  const rows = stockValuation(db);
  const low = all<{ n: number }>(db, "SELECT COUNT(*) AS n FROM products p WHERE p.active = 1 AND " + NOT_OK_SQL)[0]?.n ?? 0;
  return {
    products: rows.reduce((s, x) => s + x.products, 0),
    units: rows.reduce((s, x) => s + x.units, 0),
    costValue: rows.reduce((s, x) => s + x.costValue, 0),
    retailValue: rows.reduce((s, x) => s + x.retailValue, 0),
    low,
  };
}
