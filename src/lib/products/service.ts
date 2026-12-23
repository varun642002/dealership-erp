import "server-only";
import { get, run, type DB } from "@/lib/db";
import { moveStock } from "@/lib/db/stock";
import { UserError } from "@/lib/errors";
import type { AddUnitInput, CreateProductInput, UpdateProductInput, UpdateUnitInput } from "./schemas";

function assertCategory(db: DB, id: number) {
  if (!get(db, "SELECT 1 AS x FROM categories WHERE id = ?", id)) throw new UserError("Pick a valid category.", { categoryId: "Not found" });
}

function assertSupplier(db: DB, id: number | null) {
  if (id && !get(db, "SELECT 1 AS x FROM suppliers WHERE id = ?", id)) throw new UserError("Pick a valid supplier.", { supplierId: "Not found" });
}

export function createProduct(db: DB, input: CreateProductInput, userId: number): { id: number } {
  assertCategory(db, input.categoryId);
  assertSupplier(db, input.supplierId);
  if (get(db, "SELECT 1 AS x FROM products WHERE sku = ?", input.sku)) throw new UserError("This SKU already exists.", { sku: "Already in use" });
  const { lastInsertRowid: id } = run(
    db,
    `INSERT INTO products(sku, name, category_id, brand, model, hp, capacity, purchase_price, base_price, gst_rate, hsn, serialized,
       warranty_months, supplier_id, reorder_level, safety_stock, lead_time_days)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    input.sku,
    input.name,
    input.categoryId,
    input.brand,
    input.model,
    input.hp,
    input.capacity,
    input.purchasePrice,
    input.basePrice,
    input.gstRate,
    input.hsn,
    input.serialized ? 1 : 0,
    input.warrantyMonths,
    input.supplierId,
    input.reorderLevel,
    input.safetyStock,
    input.leadTimeDays,
  );
  if (input.supplierId) {
    run(db, "INSERT OR IGNORE INTO supplier_products(supplier_id, product_id) VALUES(?,?)", input.supplierId, id);
  }
  // Serialized machines get their stock from registered units; spares/implements can start with an opening quantity.
  if (!input.serialized && input.openingStock > 0) {
    moveStock(db, { productId: id, qtyDelta: input.openingStock, type: "opening", refType: "product", refId: id, userId });
    run(db, "UPDATE products SET opening_stock = ? WHERE id = ?", input.openingStock, id);
  }
  return { id };
}

export function updateProduct(db: DB, input: UpdateProductInput) {
  const before = get<Record<string, unknown>>(
    db,
    "SELECT sku, name, category_id, base_price, purchase_price, gst_rate, reorder_level, safety_stock, active FROM products WHERE id = ?",
    input.id,
  );
  if (!before) throw new UserError("Product not found.");
  assertCategory(db, input.categoryId);
  assertSupplier(db, input.supplierId);
  if (get(db, "SELECT 1 AS x FROM products WHERE sku = ? AND id <> ?", input.sku, input.id)) {
    throw new UserError("This SKU already exists.", { sku: "Already in use" });
  }
  run(
    db,
    `UPDATE products SET sku=?, name=?, category_id=?, brand=?, model=?, hp=?, capacity=?, purchase_price=?, base_price=?, gst_rate=?, hsn=?,
       warranty_months=?, supplier_id=?, reorder_level=?, safety_stock=?, lead_time_days=?, active=? WHERE id=?`,
    input.sku,
    input.name,
    input.categoryId,
    input.brand,
    input.model,
    input.hp,
    input.capacity,
    input.purchasePrice,
    input.basePrice,
    input.gstRate,
    input.hsn,
    input.warrantyMonths,
    input.supplierId,
    input.reorderLevel,
    input.safetyStock,
    input.leadTimeDays,
    input.active ? 1 : 0,
    input.id,
  );
  if (input.supplierId) {
    run(db, "INSERT OR IGNORE INTO supplier_products(supplier_id, product_id) VALUES(?,?)", input.supplierId, input.id);
  }
  return { before };
}

export function createCategory(db: DB, name: string, kind: "machine" | "part"): { id: number } {
  if (get(db, "SELECT 1 AS x FROM categories WHERE name = ? COLLATE NOCASE", name)) {
    throw new UserError("A category with this name already exists.", { name: "Already exists" });
  }
  return { id: run(db, "INSERT INTO categories(name, kind) VALUES(?,?)", name, kind).lastInsertRowid };
}

export function renameCategory(db: DB, id: number, name: string): { before: string } {
  const c = get<{ name: string }>(db, "SELECT name FROM categories WHERE id = ?", id);
  if (!c) throw new UserError("Category not found.");
  if (get(db, "SELECT 1 AS x FROM categories WHERE name = ? COLLATE NOCASE AND id <> ?", name, id)) {
    throw new UserError("A category with this name already exists.", { name: "Already exists" });
  }
  run(db, "UPDATE categories SET name = ? WHERE id = ?", name, id);
  return { before: c.name };
}

/** Registers one physical machine for a serialized product and counts it into stock (movement 'adjustment', ref machine_unit). */
export function addMachineUnit(db: DB, input: AddUnitInput, userId: number): { id: number } {
  const p = get<{ id: number; serialized: number }>(db, "SELECT id, serialized FROM products WHERE id = ?", input.productId);
  if (!p) throw new UserError("Product not found.");
  if (!p.serialized) throw new UserError("Only serialized products have machine units.");
  if (get(db, "SELECT 1 AS x FROM machine_units WHERE chassis_no = ?", input.chassisNo)) {
    throw new UserError("This chassis number is already registered.", { chassisNo: "Already registered" });
  }
  const { lastInsertRowid: id } = run(
    db,
    "INSERT INTO machine_units(product_id, serial_no, chassis_no, engine_no, mfg_year, status, cost) VALUES(?,?,?,?,?,'in_stock',?)",
    p.id,
    input.serialNo,
    input.chassisNo,
    input.engineNo,
    input.mfgYear,
    input.cost,
  );
  moveStock(db, { productId: p.id, qtyDelta: 1, type: "adjustment", refType: "machine_unit", refId: id, userId });
  return { id };
}

export function updateMachineUnit(db: DB, input: UpdateUnitInput) {
  if (!get(db, "SELECT 1 AS x FROM machine_units WHERE id = ?", input.id)) throw new UserError("Machine unit not found.");
  if (get(db, "SELECT 1 AS x FROM machine_units WHERE chassis_no = ? AND id <> ?", input.chassisNo, input.id)) {
    throw new UserError("This chassis number is already registered.", { chassisNo: "Already registered" });
  }
  run(
    db,
    "UPDATE machine_units SET serial_no=?, chassis_no=?, engine_no=?, mfg_year=?, cost=? WHERE id=?",
    input.serialNo,
    input.chassisNo,
    input.engineNo,
    input.mfgYear,
    input.cost,
    input.id,
  );
}
