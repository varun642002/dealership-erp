/**
 * Reorder decision rule (pure functions; documented on the /reorder page as well).
 *
 *   forecastMonthly  = average forecast demand per month over the months the lead time spans
 *                      (months = ceil(leadTimeDays / 30), at least 1, at most the forecast horizon).
 *                      For lead times up to 30 days this is simply the NEXT-MONTH forecast.
 *   demandOverLead   = forecastMonthly x leadTimeDays / 30          (units we expect to sell while waiting for delivery)
 *   target           = demandOverLead + safetyStock                 (stock position we want when the delivery arrives)
 *   available        = currentStock + incoming                      (incoming = qty on purchase orders with status 'ordered')
 *   recommended      = max(0, ceil(target - available))
 *
 * Traffic light:
 *   critical      stock <= safetyStock  OR  available < demandOverLead
 *                 (we are already into the safety buffer, or even a delivery on time will not cover the lead-time demand)
 *   reorder_soon  available < target      (covers the lead-time demand but not the safety buffer on top of it)
 *   sufficient    otherwise
 *
 * One practical guard: "stock <= safetyStock" only counts when the product has a safety stock above zero or some
 * forecast demand. Otherwise an item that never sells and has no buffer would be permanently flagged red at stock 0.
 *
 * Worked example: forecast 35/month, lead time 30 days, safety stock 5, stock 12, incoming 5
 *   demandOverLead = 35 x 30/30 = 35;  target = 35 + 5 = 40;  available = 12 + 5 = 17
 *   recommended = ceil(40 - 17) = 23;  available (17) < demandOverLead (35) -> critical.
 */

export type ReorderStatus = "critical" | "reorder_soon" | "sufficient";

export type FormulaInput = {
  forecastMonthly: number;
  leadTimeDays: number;
  safetyStock: number;
  stock: number;
  incoming: number;
};

export type FormulaResult = {
  demandOverLead: number;
  target: number;
  available: number;
  recommended: number;
  status: ReorderStatus;
};

/** Removes floating-point noise (e.g. 40.00000000000001) before ceil/compare. */
const clean = (v: number) => Math.round(v * 1e6) / 1e6;

export function computeReorder(i: FormulaInput): FormulaResult {
  const demandOverLead = clean((Math.max(0, i.forecastMonthly) * Math.max(0, i.leadTimeDays)) / 30);
  const target = clean(demandOverLead + i.safetyStock);
  const available = i.stock + i.incoming;
  const recommended = Math.max(0, Math.ceil(clean(target - available)));
  const belowSafety = i.stock <= i.safetyStock && (i.safetyStock > 0 || demandOverLead > 0);
  let status: ReorderStatus = "sufficient";
  if (belowSafety || clean(available) < demandOverLead) status = "critical";
  else if (clean(available) < target) status = "reorder_soon";
  return { demandOverLead, target, available, recommended, status };
}

/** Number of forecast months the lead time spans (1..horizon). */
export function leadWindowMonths(leadTimeDays: number, horizon: number): number {
  return Math.max(1, Math.min(horizon, Math.ceil(leadTimeDays / 30)));
}

/** Monthly demand rate to use in the formula: mean of the forecast over the lead-time window. */
export function monthlyDemandForLead(forecast: number[], leadTimeDays: number): number {
  if (forecast.length === 0) return 0;
  const w = leadWindowMonths(leadTimeDays, forecast.length);
  return forecast.slice(0, w).reduce((a, b) => a + b, 0) / w;
}

export const STATUS_LABELS: Record<ReorderStatus, string> = {
  critical: "Critical",
  reorder_soon: "Reorder soon",
  sufficient: "Sufficient",
};
