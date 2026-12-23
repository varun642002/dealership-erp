/**
 * Reorder recommendations for every active product (machines, implements and spare parts).
 *
 * Which forecast feeds the formula (see formula.ts):
 *   - product has >= 12 months with sales -> forecast of the PRODUCT's own monthly series        (basis "product")
 *   - otherwise (sparse)                  -> forecast of the product's CATEGORY, multiplied by the product's share of
 *                                            category units over the last 12 months                (basis "category_share")
 *   - no sales history at all             -> zero demand                                         (basis "none")
 * Forecasts come from the best model chosen by rolling-origin validation (src/lib/forecasting).
 */
import type { DB } from "@/lib/db";
import { getMonthlySeries } from "../forecasting/data.ts";
import { MODEL_LABELS, type ModelId } from "../forecasting/models.ts";
import { todayString } from "../forecasting/months.ts";
import { cachedForecast } from "../forecasting/summary.ts";
import { computeReorder, monthlyDemandForLead, type ReorderStatus } from "./formula.ts";

export type ForecastBasis = "product" | "category_share" | "none";

export type ReorderItem = {
  productId: number;
  sku: string;
  name: string;
  categoryId: number;
  category: string;
  kind: "machine" | "part";
  supplierId: number | null;
  supplierName: string | null;
  /** purchase price in paise, used as the PO unit cost */
  unitCost: number;
  stock: number;
  incoming: number;
  leadTimeDays: number;
  safetyStock: number;
  /** forecast units for month +1 */
  forecastNextMonth: number;
  /** monthly rate used in the formula (mean forecast over the lead-time window) */
  forecastMonthly: number;
  demandOverLead: number;
  target: number;
  available: number;
  recommended: number;
  status: ReorderStatus;
  basis: ForecastBasis;
  /** share of category demand applied (basis category_share), else 1 */
  share: number;
  model: ModelId | null;
  modelLabel: string;
  /** months with sales in the product's own history */
  activeMonths: number;
};

export type ReorderOptions = {
  asOf?: string;
  /** forecast horizon in months (default 3; raised automatically to cover the longest lead time) */
  horizonMonths?: number;
};

type ProductRow = {
  id: number; sku: string; name: string; category_id: number; category: string; kind: "machine" | "part";
  stock_qty: number; lead_time_days: number; safety_stock: number; purchase_price: number;
  supplier_id: number | null; supplier_name: string | null; incoming: number;
};

/** Minimum number of months with sales for a product to be forecast on its own. */
export const MIN_ACTIVE_MONTHS = 12;

export function getReorderRecommendations(db: DB, o: ReorderOptions = {}): ReorderItem[] {
  const asOf = o.asOf ?? todayString();
  const products = db
    .prepare(
      `SELECT p.id, p.sku, p.name, p.category_id, c.name AS category, c.kind, p.stock_qty, p.lead_time_days, p.safety_stock,
              p.purchase_price, COALESCE(p.supplier_id, (SELECT MIN(sp.supplier_id) FROM supplier_products sp WHERE sp.product_id = p.id)) AS supplier_id,
              s.name AS supplier_name,
              COALESCE((SELECT SUM(pi.qty) FROM purchase_items pi JOIN purchase_orders po ON po.id = pi.po_id
                        WHERE pi.product_id = p.id AND po.status = 'ordered'), 0) AS incoming
       FROM products p
       JOIN categories c ON c.id = p.category_id
       LEFT JOIN suppliers s ON s.id = COALESCE(p.supplier_id, (SELECT MIN(sp.supplier_id) FROM supplier_products sp WHERE sp.product_id = p.id))
       WHERE p.active = 1
       ORDER BY (c.kind = 'machine') DESC, c.name, p.name`,
    )
    .all()
    .map((r) => ({ ...r })) as ProductRow[];

  const maxLead = products.reduce((m, p) => Math.max(m, p.lead_time_days), 0);
  const horizon = Math.min(12, Math.max(o.horizonMonths ?? 3, Math.ceil(maxLead / 30), 1));

  return products.map((p): ReorderItem => {
    const series = getMonthlySeries(db, { scope: "product", id: p.id }, { asOf });
    const activeMonths = series.values.filter((v) => v > 0).length;

    let forecast: number[] = [];
    let basis: ForecastBasis = "none";
    let share = 1;
    let model: ModelId | null = null;

    if (activeMonths >= MIN_ACTIVE_MONTHS) {
      const run = cachedForecast(db, { scope: "product", id: p.id, horizon, asOf });
      if (run.forecast.length) {
        forecast = run.forecast;
        basis = "product";
        model = run.selected;
      }
    }
    if (basis === "none" && activeMonths > 0) {
      const run = cachedForecast(db, { scope: "category", id: p.category_id, horizon, asOf });
      const catLast12 = run.history.values.slice(-12).reduce((a, b) => a + b, 0);
      const prodLast12 = series.values.slice(-12).reduce((a, b) => a + b, 0);
      if (run.forecast.length && catLast12 > 0) {
        share = Math.min(1, prodLast12 / catLast12);
        forecast = run.forecast.map((v) => v * share);
        basis = "category_share";
        model = run.selected;
      }
    }

    const forecastMonthly = Math.round(monthlyDemandForLead(forecast, p.lead_time_days) * 100) / 100;
    const f = computeReorder({
      forecastMonthly,
      leadTimeDays: p.lead_time_days,
      safetyStock: p.safety_stock,
      stock: p.stock_qty,
      incoming: Number(p.incoming),
    });
    return {
      productId: p.id,
      sku: p.sku,
      name: p.name,
      categoryId: p.category_id,
      category: p.category,
      kind: p.kind,
      supplierId: p.supplier_id,
      supplierName: p.supplier_name,
      unitCost: p.purchase_price,
      stock: p.stock_qty,
      incoming: Number(p.incoming),
      leadTimeDays: p.lead_time_days,
      safetyStock: p.safety_stock,
      forecastNextMonth: Math.round((forecast[0] ?? 0) * 100) / 100,
      forecastMonthly,
      ...f,
      basis,
      share: Math.round(share * 1000) / 1000,
      model,
      modelLabel: model ? MODEL_LABELS[model] : "-",
      activeMonths,
    };
  });
}

export type ReorderSummary = {
  sufficient: number;
  reorderSoon: number;
  critical: number;
  items: ReorderItem[];
};

/** Counts per traffic-light status plus the items; for the dashboard and the /reorder header. */
export function getReorderSummary(db: DB, o: ReorderOptions = {}): ReorderSummary {
  const items = getReorderRecommendations(db, o);
  return {
    sufficient: items.filter((i) => i.status === "sufficient").length,
    reorderSoon: items.filter((i) => i.status === "reorder_soon").length,
    critical: items.filter((i) => i.status === "critical").length,
    items,
  };
}
