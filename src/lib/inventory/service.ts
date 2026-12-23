import "server-only";
import { get, run, type DB } from "@/lib/db";
import { moveStock, releaseUnit } from "@/lib/db/stock";
import { todayISO } from "@/lib/dates";
import { UserError } from "@/lib/errors";
import type { AdjustmentInput, ReturnInput, TransferInput } from "./schemas";

type ProductRow = { id: number; sku: string; name: string; serialized: number; stock_qty: number };

function loadProduct(db: DB, id: number): ProductRow {
  const p = get<ProductRow>(db, "SELECT id, sku, name, serialized, stock_qty FROM products WHERE id = ?", id);
  if (!p) throw new UserError("Product not found.", { productId: "Product not found" });
  return p;
}

function lastMovementId(db: DB, productId: number): number {
  return get<{ id: number }>(db, "SELECT MAX(id) AS id FROM stock_movements WHERE product_id = ?", productId)!.id;
}

/** Manual stock correction (stock count, damage, loss). The reason is stored in the audit log row of the movement. */
export function adjustStock(db: DB, input: AdjustmentInput, userId: number) {
  const p = loadProduct(db, input.productId);
  if (p.serialized) {
    throw new UserError("Serialized machines are adjusted by adding units on the product page.", { productId: "Serialized product" });
  }
  const qtyDelta = input.direction === "increase" ? input.qty : -input.qty;
  moveStock(db, { productId: p.id, qtyDelta, type: "adjustment", refType: "manual_adjustment", userId });
  return { movementId: lastMovementId(db, p.id), sku: p.sku, qtyDelta, before: p.stock_qty, after: p.stock_qty + qtyDelta, reason: input.reason };
}

/**
 * Transfer between dealer locations. Stock is a single pool per product (products.stock_qty), so a transfer does not change the total:
 * it is logged in stock_transfers and as a pair of movements (-qty out of the source, +qty into the destination, type 'transfer')
 * that net to zero in the ledger.
 */
export function transferStock(db: DB, input: TransferInput, userId: number) {
  const p = loadProduct(db, input.productId);
  if (p.stock_qty < input.qty) {
    throw new UserError(`Only ${p.stock_qty} of ${p.name} in stock.`, { qty: `Only ${p.stock_qty} available` });
  }
  const { lastInsertRowid: id } = run(
    db,
    "INSERT INTO stock_transfers(product_id, qty, from_location, to_location, date, user_id) VALUES(?,?,?,?,?,?)",
    p.id,
    input.qty,
    input.fromLocation,
    input.toLocation,
    todayISO(),
    userId,
  );
  const mv = "INSERT INTO stock_movements(product_id, qty_delta, type, ref_type, ref_id, user_id) VALUES(?,?, 'transfer', 'stock_transfer', ?, ?)";
  run(db, mv, p.id, -input.qty, id, userId);
  run(db, mv, p.id, input.qty, id, userId);
  return { id, sku: p.sku };
}

/** Customer return against an invoice: restores stock (movement 'return') and, for serialized machines, releases the unit. */
export function recordSalesReturn(db: DB, input: ReturnInput, userId: number) {
  const inv = get<{ id: number; no: string; status: string }>(db, "SELECT id, no, status FROM invoices WHERE id = ?", input.invoiceId);
  if (!inv) throw new UserError("Invoice not found.");
  if (inv.status === "cancelled") throw new UserError("This invoice is cancelled; its stock was already restored.");
  const p = loadProduct(db, input.productId);

  const lines = get<{ sold: number }>(
    db,
    "SELECT COALESCE(SUM(qty), 0) AS sold FROM invoice_items WHERE invoice_id = ? AND product_id = ?",
    inv.id,
    p.id,
  )!;
  if (lines.sold === 0) throw new UserError(`${p.name} is not on invoice ${inv.no}.`);

  let unitId: number | null = null;
  if (p.serialized) {
    if (!input.machineUnitId) throw new UserError("Select the machine being returned.");
    if (input.qty !== 1) throw new UserError("A serialized machine is returned one unit at a time.", { qty: "Must be 1" });
    const u = get<{ id: number; status: string; chassis_no: string }>(
      db,
      `SELECT mu.id, mu.status, mu.chassis_no FROM machine_units mu
         JOIN invoice_items ii ON ii.machine_unit_id = mu.id
        WHERE mu.id = ? AND ii.invoice_id = ? AND ii.product_id = ?`,
      input.machineUnitId,
      inv.id,
      p.id,
    );
    if (!u) throw new UserError("That machine is not on this invoice.");
    if (u.status !== "sold") throw new UserError(`Machine ${u.chassis_no} is not marked sold (status: ${u.status}).`);
    const later = get<{ n: number }>(
      db,
      `SELECT COUNT(*) AS n FROM invoice_items x JOIN invoices xi ON xi.id = x.invoice_id
        WHERE x.machine_unit_id = ? AND xi.status <> 'cancelled' AND x.id > (SELECT MAX(id) FROM invoice_items WHERE invoice_id = ? AND machine_unit_id = ?)`,
      u.id,
      inv.id,
      u.id,
    )!.n;
    if (later > 0) throw new UserError(`Machine ${u.chassis_no} was sold again on a later invoice; return it against that invoice.`);
    unitId = u.id;
  } else {
    const returned = get<{ n: number }>(
      db,
      "SELECT COALESCE(SUM(qty), 0) AS n FROM sales_returns WHERE invoice_id = ? AND product_id = ?",
      inv.id,
      p.id,
    )!.n;
    const remaining = lines.sold - returned;
    if (input.qty > remaining) {
      throw new UserError(`Only ${remaining} of ${p.name} can still be returned on ${inv.no}.`, { qty: `At most ${remaining}` });
    }
  }

  const { lastInsertRowid: id } = run(
    db,
    "INSERT INTO sales_returns(invoice_id, product_id, qty, date, reason) VALUES(?,?,?,?,?)",
    inv.id,
    p.id,
    input.qty,
    todayISO(),
    input.reason,
  );
  if (unitId) releaseUnit(db, unitId);
  moveStock(db, { productId: p.id, qtyDelta: input.qty, type: "return", refType: "sales_return", refId: id, userId });
  return { id, invoiceNo: inv.no, sku: p.sku };
}
