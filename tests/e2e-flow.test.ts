import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

// Private database, set before anything imports @/lib/db.
const dbFile = path.join(os.tmpdir(), `erp-e2e-${process.pid}.db`);
process.env.ERP_DB_PATH = dbFile;

const SRC = path.resolve("src");
function firstFile(base: string): string | null {
  for (const c of [base + ".ts", base + ".tsx", path.join(base, "index.ts")]) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  }
  return null;
}
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") return { url: "data:text/javascript,export {}", shortCircuit: true };
    let base: string | null = null;
    if (specifier.startsWith("@/")) base = path.join(SRC, specifier.slice(2));
    else if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file:") && !context.parentURL.includes("node_modules")) {
      base = path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier);
    }
    if (base && !path.extname(base)) {
      const file = firstFile(base);
      if (file) return { url: pathToFileURL(file).href, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});

const dbMod = await import("../src/lib/db/index.ts");
const sales = await import("../src/lib/sales/core.ts");
const salesQ = await import("../src/lib/sales/queries.ts");
const jobs = await import("../src/lib/service/jobs.ts");
const procurement = await import("../src/lib/procurement/index.ts");
const reorder = await import("../src/lib/reorder/recommendations.ts");
const createPo = await import("../src/lib/reorder/createPo.ts");
const inventoryQ = await import("../src/lib/inventory/queries.ts");
const numbering = await import("../src/lib/numbering.ts");
const repSales = await import("../src/lib/reports/sales.ts");
const repInv = await import("../src/lib/reports/inventory.ts");
const repSvc = await import("../src/lib/reports/service.ts");
const repFin = await import("../src/lib/reports/financial.ts");
const repCsv = await import("../src/lib/reports/csv.ts");
const range = await import("../src/lib/dashboard/range.ts");
const dates = await import("../src/lib/dates.ts");

const { all, get, run, getDb, initDb, withTransaction } = dbMod;
let db: ReturnType<typeof getDb>;
let adminId = 0;

before(async () => {
  db = getDb();
  await initDb();
  adminId = get<{ id: number }>(db, "SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1")!.id;
});

after(() => {
  try {
    db.close();
  } catch {
    /* already closed */
  }
  for (const s of ["", "-wal", "-shm"]) fs.rmSync(dbFile + s, { force: true });
});

const tx = <T>(fn: () => T) => withTransaction(db, fn);

test("quotation -> order -> invoice -> payment -> delivered (warranty) -> service job on that unit", () => {
  const unit = get<{ id: number; product_id: number }>(
    db,
    `SELECT mu.id, mu.product_id FROM machine_units mu JOIN products p ON p.id = mu.product_id
      WHERE mu.status = 'in_stock' AND p.warranty_months > 0 ORDER BY mu.id LIMIT 1`,
  )!;
  assert.ok(unit, "seed has an in-stock machine with a warranty");
  const customerId = get<{ id: number }>(db, "SELECT id FROM customers ORDER BY id LIMIT 1")!.id;
  const line = { productId: unit.product_id, machineUnitId: unit.id, qty: 1 };

  const quote = tx(() => sales.createQuotationCore(db, { customerId, lines: [line], userId: adminId, status: "sent" }));
  assert.match(quote.no, /^QT-/);
  tx(() => sales.setQuotationStatusCore(db, quote.id, "accepted"));

  const order = tx(() => sales.convertQuotationToOrderCore(db, quote.id, adminId));
  assert.equal(get<{ status: string }>(db, "SELECT status FROM quotations WHERE id = ?", quote.id)!.status, "converted");
  const confirmed = tx(() => sales.confirmOrderCore(db, order.id));
  assert.equal(confirmed.reserved, 1);
  assert.equal(get<{ status: string }>(db, "SELECT status FROM machine_units WHERE id = ?", unit.id)!.status, "reserved");

  const inv = tx(() => sales.createInvoiceCore(db, { customerId, lines: [line], quotationId: quote.id, orderId: order.id, userId: adminId }));
  assert.equal(get<{ status: string }>(db, "SELECT status FROM machine_units WHERE id = ?", unit.id)!.status, "sold");
  assert.equal(get<{ status: string }>(db, "SELECT status FROM sales_orders WHERE id = ?", order.id)!.status, "invoiced");

  const half = Math.floor(inv.total / 2);
  const p1 = tx(() => sales.recordPaymentCore(db, { invoiceId: inv.id, amount: half, mode: "upi", userId: adminId }));
  assert.equal(p1.status, "partial");
  const p2 = tx(() => sales.recordPaymentCore(db, { invoiceId: inv.id, amount: inv.total - half, mode: "bank", userId: adminId }));
  assert.equal(p2.status, "paid");
  assert.equal(p2.balance, 0);

  const delivered = tx(() => sales.markDeliveredCore(db, inv.id));
  assert.equal(delivered.warranties, 1);
  const w = get<{ start: string; end: string }>(db, "SELECT start, end FROM warranties WHERE machine_unit_id = ? AND invoice_id = ?", unit.id, inv.id)!;
  assert.ok(w.end > w.start);

  const job = tx(() =>
    jobs.createJob(
      db,
      { customerId, machineUnitId: unit.id, machineModel: null, registrationNo: null, complaint: "Hydraulic lift slow", type: "warranty", technicianId: null },
      { userId: adminId, audit: () => undefined },
    ),
  );
  assert.match(job.jobNo, /^JC-/);
  const row = get<{ type: string; machine_unit_id: number }>(db, "SELECT type, machine_unit_id FROM service_jobs WHERE id = ?", job.id)!;
  assert.deepEqual([row.type, row.machine_unit_id], ["warranty", unit.id]);
  // the new invoice is visible to the report layer
  const today = dates.todayISO();
  const rep = repSales.salesSummary(db, { from: today, to: today });
  assert.ok(rep.invoices >= 1 && rep.total >= inv.total);
  assert.equal(salesQ.getInvoiceById(db, inv.id)!.status, "paid");
});

test("low stock -> reorder recommendation -> draft PO -> ordered -> received raises stock", () => {
  const part = get<{ id: number; stock_qty: number; supplier_id: number }>(
    db,
    `SELECT p.id, p.stock_qty, p.supplier_id FROM products p JOIN categories c ON c.id = p.category_id
      WHERE c.kind = 'part' AND p.active = 1 AND p.supplier_id IS NOT NULL AND p.stock_qty >= 5 ORDER BY p.stock_qty DESC LIMIT 1`,
  )!;
  assert.ok(part, "a stocked part with a supplier exists");
  const customerId = get<{ id: number }>(db, "SELECT id FROM customers ORDER BY id LIMIT 1")!.id;

  // sell all but one unit so the part falls to / below its reorder level
  tx(() => sales.createInvoiceCore(db, { customerId, lines: [{ productId: part.id, qty: part.stock_qty - 1 }], userId: adminId }));
  const after = get<{ stock_qty: number; reorder_level: number }>(db, "SELECT stock_qty, reorder_level FROM products WHERE id = ?", part.id)!;
  assert.equal(after.stock_qty, 1);
  if (after.reorder_level < 1) run(db, "UPDATE products SET reorder_level = 2 WHERE id = ?", part.id);
  assert.ok(inventoryQ.getLowStock(db).some((r) => r.id === part.id), "shows on the low-stock list");

  const rec = reorder.getReorderRecommendations(db).find((r) => r.productId === part.id)!;
  assert.ok(rec, "product is in the reorder recommendations");
  assert.ok(rec.recommended > 0, `recommended qty > 0 (got ${rec.recommended})`);
  assert.notEqual(rec.status, "sufficient");
  assert.equal(rec.supplierId, part.supplier_id);

  const { groups, noSupplier } = createPo.groupBySupplier([
    { productId: rec.productId, supplierId: rec.supplierId, qty: rec.recommended, unitCost: rec.unitCost, leadTimeDays: rec.leadTimeDays },
  ]);
  assert.equal(noSupplier.length, 0);
  const [po] = tx(() => createPo.createDraftPurchaseOrders(db, groups, () => numbering.nextNumber(db, "PO")));
  assert.equal(get<{ status: string; source: string }>(db, "SELECT status, source FROM purchase_orders WHERE id = ?", po.id)!.source, "reorder_recommendation");

  // an open order now counts as incoming stock only once it is ordered
  tx(() => procurement.markPurchaseOrdered(db, po.id));
  const incoming = reorder.getReorderRecommendations(db).find((r) => r.productId === part.id)!.incoming;
  assert.ok(incoming >= rec.recommended, "ordered quantity shows as incoming");

  tx(() => procurement.receivePurchaseOrder(db, { poId: po.id, units: [], userId: adminId }));
  assert.equal(get<{ status: string }>(db, "SELECT status FROM purchase_orders WHERE id = ?", po.id)!.status, "received");
  assert.equal(get<{ stock_qty: number }>(db, "SELECT stock_qty FROM products WHERE id = ?", part.id)!.stock_qty, 1 + rec.recommended);
  assert.throws(() => tx(() => procurement.receivePurchaseOrder(db, { poId: po.id, units: [] })), /already been received/);
});

test("report queries agree with each other on the seeded data", () => {
  const r = { from: "2024-01-01", to: dates.todayISO() };
  const sum = repSales.salesSummary(db, r);
  const months = repSales.salesByMonth(db, r);
  assert.equal(months.reduce((a, m) => a + m.revenue, 0), sum.total);
  assert.equal(months.reduce((a, m) => a + m.units, 0), sum.units);
  assert.equal(months.length, range.monthList(r).length);
  const byProduct = repSales.salesByProduct(db, r).reduce((a, p) => a + p.revenue, 0);
  const byCategory = repSales.salesByCategory(db, r).reduce((a, c) => a + c.revenue, 0);
  assert.equal(byProduct, byCategory);
  for (const g of [repSales.salesByCustomerType(db, r), repSales.salesByDistrict(db, r), repSales.salesBySaleType(db, r)]) {
    assert.equal(g.reduce((a, x) => a + x.revenue, 0), sum.total);
    assert.equal(g.reduce((a, x) => a + x.invoices, 0), sum.invoices);
  }
  assert.equal(repSales.subsidyByScheme(db, r).reduce((a, s) => a + s.subsidy, 0), sum.subsidy);

  const fin = repFin.sumFinancials(repFin.financialsForRange(db, { from: "2026-01-01", to: dates.todayISO() }));
  assert.equal(fin.profit, fin.salesExGst - fin.purchaseCost - fin.expenses);
  assert.ok(fin.salesExGst <= fin.sales);

  const svc = repSvc.serviceSummary(db, r);
  assert.equal(svc.labour + svc.parts <= svc.revenue + 1, true);
  assert.equal(repSvc.jobsByStatus(db, r).reduce((a, x) => a + x.jobs, 0), svc.opened);

  const today = dates.todayISO();
  const flow = repInv.getStockFlow(db, today);
  for (const p of flow.dead) assert.ok(p.stock > 0 && p.sold180 === 0);
  for (const p of flow.slow) assert.ok(p.stock > 0 && p.sold90 === 0 && p.sold180 > 0);
  for (const p of flow.fast) assert.ok(p.sold90 > 0);
  const t = repInv.stockTotals(db);
  assert.equal(t.costValue, repInv.stockValuation(db).reduce((a, v) => a + v.costValue, 0));
});

test("CSV export neutralises spreadsheet formulas and keeps numbers numeric", () => {
  const csv = repCsv.sectionsCsv([
    { title: "T", header: ["Name", "Amount"], rows: [["=HYPERLINK(\"http://x\")", -12.5], ["+1+1", 3], ["@SUM(A1)", 0], ["-2+3", 1], ["Normal, with comma", 2]] },
  ]);
  const lines = csv.trim().split("\r\n");
  assert.equal(lines[2], `"'=HYPERLINK(""http://x"")",-12.5`);
  assert.equal(lines[3], "'+1+1,3");
  assert.equal(lines[4], "'@SUM(A1),0");
  assert.equal(lines[5], "'-2+3,1");
  assert.equal(lines[6], `"Normal, with comma",2`);
});

test("date range parsing falls back safely", () => {
  const today = dates.todayISO();
  const d = range.parseRange({});
  assert.equal(d.to, today);
  assert.ok(d.from <= d.to && d.from.endsWith("-01"));
  assert.deepEqual(range.parseRange({ from: "2026-05-10", to: "2026-01-01" }), { from: "2026-01-01", to: "2026-05-10" });
  assert.equal(range.parseRange({ from: "garbage", to: "2026-02-30x" }).to, today);
  assert.equal(all(db, "SELECT 1 AS x").length, 1);
});
