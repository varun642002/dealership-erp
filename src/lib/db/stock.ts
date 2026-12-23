import "server-only";
import { get, run, type DB } from "@/lib/db";
import { UserError } from "@/lib/errors";

export type StockMovementType = "opening" | "purchase" | "sale" | "transfer" | "return" | "adjustment" | "service_use";

export type MoveStockInput = {
  productId: number;
  /** positive = stock in, negative = stock out */
  qtyDelta: number;
  type: StockMovementType;
  refType?: string | null;
  refId?: number | null;
  userId?: number | null;
};

/** Updates products.stock_qty and appends a stock_movements row. Throws UserError if stock would go negative. */
export function moveStock(db: DB, m: MoveStockInput): void {
  if (!Number.isInteger(m.qtyDelta) || m.qtyDelta === 0) throw new UserError("Stock quantity change must be a non-zero whole number.");
  const p = get<{ stock_qty: number; name: string }>(db, "SELECT stock_qty, name FROM products WHERE id = ?", m.productId);
  if (!p) throw new UserError("Product not found.");
  if (p.stock_qty + m.qtyDelta < 0) {
    throw new UserError(`Insufficient stock for ${p.name}: ${p.stock_qty} available.`);
  }
  run(db, "UPDATE products SET stock_qty = stock_qty + ? WHERE id = ?", m.qtyDelta, m.productId);
  run(
    db,
    "INSERT INTO stock_movements(product_id, qty_delta, type, ref_type, ref_id, user_id) VALUES(?,?,?,?,?,?)",
    m.productId,
    m.qtyDelta,
    m.type,
    m.refType ?? null,
    m.refId ?? null,
    m.userId ?? null,
  );
}

/**
 * Marks a serialized machine unit as sold (from in_stock or reserved). Throws UserError otherwise.
 * Does NOT touch products.stock_qty: the caller must also call moveStock({qtyDelta:-1, type:'sale'}).
 */
export function markUnitSold(db: DB, unitId: number): { id: number; product_id: number } {
  const u = get<{ id: number; product_id: number; status: string; chassis_no: string }>(
    db,
    "SELECT id, product_id, status, chassis_no FROM machine_units WHERE id = ?",
    unitId,
  );
  if (!u) throw new UserError("Machine unit not found.");
  if (u.status !== "in_stock" && u.status !== "reserved") {
    throw new UserError(`Machine ${u.chassis_no} is not available (status: ${u.status}).`);
  }
  run(db, "UPDATE machine_units SET status = 'sold' WHERE id = ?", unitId);
  return { id: u.id, product_id: u.product_id };
}

/** Reverse of markUnitSold (sale cancelled or returned): sold -> in_stock. Throws UserError if the unit is not sold. Caller must also moveStock +1. */
export function releaseUnit(db: DB, unitId: number): void {
  const r = run(db, "UPDATE machine_units SET status = 'in_stock' WHERE id = ? AND status = 'sold'", unitId);
  if (!r.changes) throw new UserError("That machine is not marked sold, so it cannot be released back to stock.");
}
