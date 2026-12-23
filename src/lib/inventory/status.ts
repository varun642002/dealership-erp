/** Pure stock-level classification (no server-only imports, safe in client components and the reorder module). */

export type StockStatus = "ok" | "low" | "critical";

export type StockLevels = {
  stock_qty: number;
  reorder_level: number;
  safety_stock?: number | null;
};

/** critical: stock <= safety stock; low: stock <= reorder level; otherwise ok. */
export function getStockStatus(p: StockLevels): StockStatus {
  const safety = p.safety_stock ?? 0;
  if (p.stock_qty <= safety) return "critical";
  if (p.stock_qty <= p.reorder_level) return "low";
  return "ok";
}

export const STOCK_STATUS_LABEL: Record<StockStatus, string> = {
  ok: "In stock",
  low: "Low stock",
  critical: "Critical",
};

/** SQL predicate equivalent to getStockStatus(p) !== 'ok' for a products alias `p`. */
export const NOT_OK_SQL = "(p.stock_qty <= p.reorder_level OR p.stock_qty <= p.safety_stock)";
