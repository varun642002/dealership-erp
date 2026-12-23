import test, { before } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import os from "node:os";
import path from "node:path";

// Private database + alias resolution (@/ -> src/, server-only -> no-op, extensionless relative imports) for plain `node --test`.
process.env.ERP_DB_PATH = path.join(os.tmpdir(), `erp-products-${process.pid}.db`);
const hooks = `
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
let root = "";
export function initialize(d) { root = d.root; }
function tryFile(base) {
  for (const c of [base, base + ".ts", base + ".tsx", path.join(base, "index.ts")]) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return pathToFileURL(c).href;
  }
  return null;
}
export async function resolve(spec, ctx, next) {
  if (spec === "server-only") return { url: "data:text/javascript,export {}", shortCircuit: true };
  if (spec.startsWith("@/")) {
    const u = tryFile(path.join(root, "src", spec.slice(2)));
    if (u) return { url: u, shortCircuit: true };
  }
  if ((spec.startsWith("./") || spec.startsWith("../")) && ctx.parentURL?.startsWith("file:") && !ctx.parentURL.includes("node_modules")) {
    const u = tryFile(path.resolve(path.dirname(fileURLToPath(ctx.parentURL)), spec));
    if (u) return { url: u, shortCircuit: true };
  }
  return next(spec, ctx);
}
`;
register("data:text/javascript," + encodeURIComponent(hooks), {
  parentURL: import.meta.url,
  data: { root: process.cwd() },
});

const { getDb, initDb, get, run, withTransaction } = await import("@/lib/db");
const { audit } = await import("@/lib/audit");
const { markUnitSold, moveStock } = await import("@/lib/db/stock");
const inv = await import("@/lib/inventory");
const prod = await import("@/lib/products");
const { UserError } = await import("@/lib/errors");

const db = getDb();
let userId = 0;
let catId = 0;
let custId = 0;

const baseProduct = {
  sku: "T-BASE",
  name: "Test product",
  categoryId: 0,
  brand: null,
  model: null,
  hp: null,
  capacity: null,
  purchasePrice: 80000,
  basePrice: 100000,
  gstRate: 18,
  hsn: "8432",
  warrantyMonths: 12,
  supplierId: null,
  reorderLevel: 5,
  safetyStock: 2,
  leadTimeDays: 10,
  serialized: false,
  openingStock: 0,
};

before(async () => {
  try {
    await initDb();
  } catch {
    /* other modules' seeds may be unfinished; this suite builds its own fixtures */
  }
  userId = run(db, "INSERT INTO users(name, email, password_hash, role) VALUES('Tester', 'products-test@example.in', 'x', 'inventory')").lastInsertRowid;
  catId = prod.createCategory(db, "Test category", "part").id;
  custId = run(db, "INSERT INTO customers(name, phone) VALUES('Test Customer', '9000000000')").lastInsertRowid;
});

const mk = (over: Partial<typeof baseProduct>) => prod.createProduct(db, { ...baseProduct, categoryId: catId, ...over }, userId).id;
const stockOf = (id: number) => get<{ stock_qty: number }>(db, "SELECT stock_qty FROM products WHERE id = ?", id)!.stock_qty;

test("getStockStatus: critical <= safety, low <= reorder, else ok", () => {
  assert.equal(inv.getStockStatus({ stock_qty: 10, reorder_level: 5, safety_stock: 2 }), "ok");
  assert.equal(inv.getStockStatus({ stock_qty: 5, reorder_level: 5, safety_stock: 2 }), "low");
  assert.equal(inv.getStockStatus({ stock_qty: 2, reorder_level: 5, safety_stock: 2 }), "critical");
  assert.equal(inv.getStockStatus({ stock_qty: 0, reorder_level: 0 }), "critical");
  assert.equal(inv.getStockStatus({ stock_qty: 3, reorder_level: 3, safety_stock: null }), "low");
});

test("createProduct: unique SKU, opening stock logged as movement", () => {
  const id = mk({ sku: "T-OPEN", openingStock: 7 });
  assert.equal(stockOf(id), 7);
  const led = inv.getLedger(db, id);
  assert.equal(led.length, 1);
  assert.equal(led[0].type, "opening");
  assert.throws(() => mk({ sku: "T-OPEN" }), (e) => e instanceof UserError && !!e.fieldErrors?.sku);
});

test("serialized product ignores opening stock; units add stock; duplicate chassis rejected", () => {
  const id = mk({ sku: "T-SER", serialized: true, openingStock: 5 });
  assert.equal(stockOf(id), 0);
  const unit = { productId: id, serialNo: null, chassisNo: "T-CH-1", engineNo: "E1", mfgYear: 2026, cost: 500000 };
  prod.addMachineUnit(db, unit, userId);
  assert.equal(stockOf(id), 1);
  assert.throws(() => prod.addMachineUnit(db, unit, userId), UserError);
  assert.equal(stockOf(id), 1);
  const plain = mk({ sku: "T-NOTSER" });
  assert.throws(() => prod.addMachineUnit(db, { ...unit, productId: plain, chassisNo: "T-CH-2" }, userId), UserError);
  assert.equal(prod.listUnits(db, id).length, 1);
  assert.equal(prod.listUnits(db, id)[0].cost, null);
  assert.equal(prod.listUnits(db, id, true)[0].cost, 500000);
});

test("categories: duplicate names rejected (case-insensitive), rename works", () => {
  assert.throws(() => prod.createCategory(db, "test CATEGORY", "part"), UserError);
  const c = prod.createCategory(db, "Temp cat", "machine").id;
  prod.renameCategory(db, c, "Temp cat 2");
  assert.equal(get<{ name: string }>(db, "SELECT name FROM categories WHERE id = ?", c)!.name, "Temp cat 2");
  assert.throws(() => prod.renameCategory(db, c, "Test category"), UserError);
});

test("adjustStock: increase, decrease, no negative stock, reason surfaces in ledger", () => {
  const id = mk({ sku: "T-ADJ", openingStock: 10 });
  withTransaction(db, () => {
    const r = inv.adjustStock(db, { productId: id, direction: "decrease", qty: 3, reason: "Damaged in godown" }, userId);
    audit(db, { action: "stock.adjust", entity: "stock_movement", entityId: r.movementId, detail: { reason: r.reason } });
  });
  assert.equal(stockOf(id), 7);
  inv.adjustStock(db, { productId: id, direction: "increase", qty: 1, reason: "Count correction" }, userId);
  assert.equal(stockOf(id), 8);
  assert.throws(() => inv.adjustStock(db, { productId: id, direction: "decrease", qty: 99, reason: "oops" }, userId), UserError);
  assert.equal(stockOf(id), 8);
  const led = inv.getLedger(db, id);
  assert.equal(led.at(-1)!.balance, 8);
  assert.equal(led.find((r) => r.qty_delta === -3)!.note, "Damaged in godown");
  assert.ok(inv.getRecentAdjustments(db).some((r) => r.reason === "Damaged in godown"));
  const ser = mk({ sku: "T-ADJ-SER", serialized: true });
  assert.throws(() => inv.adjustStock(db, { productId: ser, direction: "increase", qty: 1, reason: "nope" }, userId), UserError);
});

test("transferStock: total unchanged, logged twice, validates quantity", () => {
  const id = mk({ sku: "T-TRF", openingStock: 6 });
  inv.transferStock(db, { productId: id, qty: 4, fromLocation: "Warehouse", toLocation: "Showroom" }, userId);
  assert.equal(stockOf(id), 6);
  const led = inv.getLedger(db, id).filter((r) => r.type === "transfer");
  assert.deepEqual(led.map((r) => r.qty_delta), [-4, 4]);
  assert.equal(led[0].note, "Warehouse -> Showroom");
  assert.equal(inv.getLedger(db, id).at(-1)!.balance, 6);
  assert.equal(inv.getRecentTransfers(db)[0].qty, 4);
  assert.throws(() => inv.transferStock(db, { productId: id, qty: 7, fromLocation: "Warehouse", toLocation: "Showroom" }, userId), UserError);
  const row = inv.getStockRegister(db, { q: "T-TRF" })[0];
  assert.equal(row.transfers, 4);
});

test("stock register reconciles: opening + purchases - sales + returns + adjustments - service use = current", () => {
  const id = mk({ sku: "T-REG", openingStock: 20 });
  moveStock(db, { productId: id, qtyDelta: 5, type: "purchase", userId });
  moveStock(db, { productId: id, qtyDelta: -8, type: "sale", userId });
  moveStock(db, { productId: id, qtyDelta: 1, type: "return", userId });
  moveStock(db, { productId: id, qtyDelta: -2, type: "service_use", userId });
  inv.adjustStock(db, { productId: id, direction: "decrease", qty: 1, reason: "Lost" }, userId);
  const rows = inv.getStockRegister(db);
  assert.ok(rows.length >= 1);
  for (const r of rows) {
    assert.equal(r.opening + r.purchases - r.sales + r.returns + r.adjustments - r.service_use, r.stock_qty, r.sku);
  }
  const mine = rows.find((r) => r.sku === "T-REG")!;
  assert.deepEqual(
    [mine.opening, mine.purchases, mine.sales, mine.returns, mine.adjustments, mine.service_use, mine.stock_qty],
    [20, 5, 8, 1, -1, 2, 15],
  );
});

test("low-stock list and register filters", () => {
  const low = mk({ sku: "T-LOW", openingStock: 4, reorderLevel: 5, safetyStock: 1 });
  const crit = mk({ sku: "T-CRIT", openingStock: 1, reorderLevel: 5, safetyStock: 1 });
  const fine = mk({ sku: "T-FINE", openingStock: 50, reorderLevel: 5, safetyStock: 1 });
  const ids = inv.getLowStock(db).map((r) => r.id);
  assert.ok(ids.includes(low) && ids.includes(crit) && !ids.includes(fine));
  const reg = inv.getStockRegister(db, { status: "low", q: "T-" }).map((r) => r.sku);
  assert.ok(reg.includes("T-LOW") && reg.includes("T-CRIT") && !reg.includes("T-FINE"));
  assert.ok(inv.getStockRegister(db, { kind: "machine", q: "T-LOW" }).length === 0);
});

function makeInvoice(no: string, lines: { productId: number; qty: number; unitId?: number }[]): number {
  const invId = run(
    db,
    "INSERT INTO invoices(no, customer_id, date, total, status) VALUES(?,?,?,?, 'unpaid')",
    no, custId, "2026-01-01", 100,
  ).lastInsertRowid;
  for (const l of lines) {
    run(
      db,
      "INSERT INTO invoice_items(invoice_id, product_id, machine_unit_id, description, qty, rate) VALUES(?,?,?,?,?,100)",
      invId, l.productId, l.unitId ?? null, "item", l.qty,
    );
  }
  return invId;
}

test("sales return: restores stock, enforces remaining quantity", () => {
  const id = mk({ sku: "T-RET", openingStock: 10 });
  moveStock(db, { productId: id, qtyDelta: -3, type: "sale", userId });
  const invId = makeInvoice("T-INV-1", [{ productId: id, qty: 3 }]);
  assert.equal(inv.findInvoiceByNo(db, "t-inv-1")!.id, invId);
  const r = (qty: number) => inv.recordSalesReturn(db, { invoiceId: invId, productId: id, machineUnitId: null, qty, reason: "Wrong item" }, userId);
  r(2);
  assert.equal(stockOf(id), 9);
  assert.throws(() => r(2), UserError);
  assert.equal(inv.getReturnableLines(db, invId)[0].returnable, 1);
  r(1);
  assert.equal(stockOf(id), 10);
  assert.throws(() => r(1), UserError);
  assert.equal(inv.getRecentReturns(db)[0].invoice_no, "T-INV-1");
  const other = mk({ sku: "T-RET-X" });
  assert.throws(() => inv.recordSalesReturn(db, { invoiceId: invId, productId: other, machineUnitId: null, qty: 1, reason: "x" }, userId), UserError);
  const led = inv.getLedger(db, id).filter((x) => x.type === "return");
  assert.equal(led.length, 2);
  assert.equal(led[0].note, "Wrong item");
});

test("sales return of a serialized machine releases the unit", () => {
  const id = mk({ sku: "T-RSER", serialized: true });
  const unitId = prod.addMachineUnit(db, { productId: id, serialNo: null, chassisNo: "T-CH-R1", engineNo: null, mfgYear: null, cost: 100 }, userId).id;
  markUnitSold(db, unitId);
  moveStock(db, { productId: id, qtyDelta: -1, type: "sale", userId });
  const invId = makeInvoice("T-INV-2", [{ productId: id, qty: 1, unitId }]);
  const lines = inv.getReturnableLines(db, invId);
  assert.equal(lines[0].returnable, 1);
  assert.equal(lines[0].chassis_no, "T-CH-R1");
  const base = { invoiceId: invId, productId: id, qty: 1, reason: "Defective" };
  assert.throws(() => inv.recordSalesReturn(db, { ...base, machineUnitId: null }, userId), UserError);
  inv.recordSalesReturn(db, { ...base, machineUnitId: unitId }, userId);
  assert.equal(stockOf(id), 1);
  assert.equal(get<{ status: string }>(db, "SELECT status FROM machine_units WHERE id = ?", unitId)!.status, "in_stock");
  assert.throws(() => inv.recordSalesReturn(db, { ...base, machineUnitId: unitId }, userId), UserError);
  assert.equal(inv.getReturnableLines(db, invId)[0].returnable, 0);
});

test("serialized return only against the unit's latest non-cancelled sale", () => {
  const id = mk({ sku: "T-RLATE", serialized: true });
  const unitId = prod.addMachineUnit(db, { productId: id, serialNo: null, chassisNo: "T-CH-R2", engineNo: null, mfgYear: null, cost: 100 }, userId).id;
  markUnitSold(db, unitId);
  moveStock(db, { productId: id, qtyDelta: -1, type: "sale", userId });
  const first = makeInvoice("T-INV-L1", [{ productId: id, qty: 1, unitId }]);
  const second = makeInvoice("T-INV-L2", [{ productId: id, qty: 1, unitId }]);
  const args = (invoiceId: number) => ({ invoiceId, productId: id, machineUnitId: unitId, qty: 1, reason: "x" });
  assert.equal(inv.getReturnableLines(db, first)[0].returnable, 0);
  assert.throws(() => inv.recordSalesReturn(db, args(first), userId), /sold again/);
  run(db, "UPDATE invoices SET status = 'cancelled' WHERE id = ?", second);
  assert.equal(inv.getReturnableLines(db, first)[0].returnable, 1);
  inv.recordSalesReturn(db, args(first), userId);
  assert.equal(get<{ status: string }>(db, "SELECT status FROM machine_units WHERE id = ?", unitId)!.status, "in_stock");
});

test("cancelled invoices cannot take returns", () => {
  const id = mk({ sku: "T-CANC", openingStock: 2 });
  const invId = makeInvoice("T-INV-3", [{ productId: id, qty: 1 }]);
  run(db, "UPDATE invoices SET status = 'cancelled' WHERE id = ?", invId);
  assert.throws(() => inv.recordSalesReturn(db, { invoiceId: invId, productId: id, machineUnitId: null, qty: 1, reason: "x" }, userId), UserError);
});

test("updateProduct and listProducts filters", () => {
  const id = mk({ sku: "T-UPD", name: "Updatable thing" });
  prod.updateProduct(db, { ...baseProduct, id, categoryId: catId, sku: "t-upd", name: "Renamed", basePrice: 123400, active: false });
  const p = prod.getProduct(db, id)!;
  assert.equal(p.name, "Renamed");
  assert.equal(p.base_price, 123400);
  assert.equal(p.active, 0);
  assert.equal(prod.listProducts(db, { q: "Renamed" }).length, 0);
  assert.equal(prod.listProducts(db, { q: "Renamed", status: "inactive" }).length, 1);
  assert.equal(prod.listProducts(db, { categoryId: catId, kind: "part", status: "all" }).some((r) => r.id === id), true);
});

test("schemas parse form values", () => {
  const ok = prod.createProductSchema.safeParse({
    sku: " tr-1 ", name: "X", categoryId: "3", brand: "", hp: "", purchasePrice: "1,25,000.50", basePrice: "150000", gstRate: "12",
    hsn: "", warrantyMonths: "24", supplierId: "", reorderLevel: "1", safetyStock: "0", leadTimeDays: "14", serialized: "on",
  });
  assert.ok(ok.success, JSON.stringify(ok.error?.issues));
  assert.equal(ok.data.sku, "TR-1");
  assert.equal(ok.data.purchasePrice, 12500050);
  assert.equal(ok.data.hp, null);
  assert.equal(ok.data.supplierId, null);
  assert.equal(ok.data.serialized, true);
  assert.equal(ok.data.openingStock, 0);
  assert.equal(inv.transferSchema.safeParse({ productId: 1, qty: 1, fromLocation: "Showroom", toLocation: "Showroom" }).success, false);
  assert.equal(inv.adjustmentSchema.safeParse({ productId: 1, direction: "increase", qty: 0, reason: "abc" }).success, false);
});

test("csv escapes quotes/commas and neutralises formulas", () => {
  const out = inv.toCsv(["a", "b"], [["x,y", 'say "hi"'], ["=1+1", -5], [null, "@cmd"]]);
  assert.equal(out, 'a,b\r\n"x,y","say ""hi"""\r\n\'=1+1,-5\r\n,\'@cmd\r\n');
});
