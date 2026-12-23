import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { computeReorder, leadWindowMonths, monthlyDemandForLead } from "../src/lib/reorder/formula.ts";
import { createDraftPurchaseOrders, groupBySupplier } from "../src/lib/reorder/createPo.ts";
import { getReorderRecommendations, getReorderSummary } from "../src/lib/reorder/recommendations.ts";
import { getBreakdowns, getMonthlySeries, monthProfile, seasonProfile } from "../src/lib/forecasting/data.ts";
import { runForecast } from "../src/lib/forecasting/run.ts";
import { loadForecastRun, saveForecastRun } from "../src/lib/forecasting/store.ts";

test("worked example: forecast 35, stock 12, incoming 5, safety 5, lead 30d -> order 23", () => {
  const r = computeReorder({ forecastMonthly: 35, leadTimeDays: 30, safetyStock: 5, stock: 12, incoming: 5 });
  assert.equal(r.demandOverLead, 35);
  assert.equal(r.target, 40);
  assert.equal(r.available, 17);
  assert.equal(r.recommended, 23);
  assert.equal(r.status, "critical"); // 17 < demand over lead time (35)
});

test("lead time scales demand: 45 days -> 1.5 months of demand, fractional target rounds up", () => {
  const r = computeReorder({ forecastMonthly: 10, leadTimeDays: 45, safetyStock: 2, stock: 3, incoming: 0 });
  assert.equal(r.demandOverLead, 15);
  assert.equal(r.target, 17);
  assert.equal(r.recommended, 14);
  const r2 = computeReorder({ forecastMonthly: 3.3, leadTimeDays: 14, safetyStock: 1, stock: 0, incoming: 0 });
  assert.equal(r2.recommended, Math.ceil((3.3 * 14) / 30 + 1)); // 2.54 -> 3
});

test("recommended is never negative and ignores floating-point noise", () => {
  assert.equal(computeReorder({ forecastMonthly: 5, leadTimeDays: 30, safetyStock: 2, stock: 50, incoming: 0 }).recommended, 0);
  // 0.1 * 3 + 0.2 style noise must not push 40.00000000000001 up to 41
  assert.equal(computeReorder({ forecastMonthly: 35, leadTimeDays: 30, safetyStock: 5, stock: 0, incoming: 0 }).recommended, 40);
  assert.equal(computeReorder({ forecastMonthly: 0.7 * 3, leadTimeDays: 30, safetyStock: 0, stock: 0, incoming: 0 }).recommended, 3);
});

test("traffic light thresholds", () => {
  const base = { forecastMonthly: 10, leadTimeDays: 30, safetyStock: 4 }; // demandOverLead 10, target 14
  // stock at/below safety stock -> critical, even with a big delivery on the way
  assert.equal(computeReorder({ ...base, stock: 4, incoming: 100 }).status, "critical");
  assert.equal(computeReorder({ ...base, stock: 3, incoming: 100 }).status, "critical");
  // stock + incoming below lead-time demand -> critical
  assert.equal(computeReorder({ ...base, stock: 6, incoming: 3 }).status, "critical");
  // covers lead-time demand (10) but not the target (14) -> reorder soon
  assert.equal(computeReorder({ ...base, stock: 6, incoming: 4 }).status, "reorder_soon");
  assert.equal(computeReorder({ ...base, stock: 9, incoming: 4 }).status, "reorder_soon");
  // reaches the target exactly -> sufficient
  assert.equal(computeReorder({ ...base, stock: 10, incoming: 4 }).status, "sufficient");
  assert.equal(computeReorder({ ...base, stock: 30, incoming: 0 }).status, "sufficient");
});

test("item with no safety stock and no demand is not flagged critical at zero stock", () => {
  const r = computeReorder({ forecastMonthly: 0, leadTimeDays: 14, safetyStock: 0, stock: 0, incoming: 0 });
  assert.equal(r.status, "sufficient");
  assert.equal(r.recommended, 0);
  assert.equal(computeReorder({ forecastMonthly: 0, leadTimeDays: 14, safetyStock: 1, stock: 1, incoming: 0 }).status, "critical");
});

test("lead-time window uses the mean forecast over the months it spans", () => {
  assert.equal(leadWindowMonths(21, 3), 1);
  assert.equal(leadWindowMonths(45, 3), 2);
  assert.equal(leadWindowMonths(200, 3), 3);
  assert.equal(monthlyDemandForLead([10, 20, 30], 21), 10); // next-month forecast
  assert.equal(monthlyDemandForLead([10, 20, 30], 60), 15);
  assert.equal(monthlyDemandForLead([], 30), 0);
});

test("groupBySupplier splits by supplier and reports lines with none", () => {
  const { groups, noSupplier } = groupBySupplier([
    { productId: 1, supplierId: 7, qty: 2, unitCost: 100 },
    { productId: 2, supplierId: 8, qty: 1, unitCost: 50 },
    { productId: 3, supplierId: 7, qty: 4, unitCost: 10 },
    { productId: 4, supplierId: null, qty: 1, unitCost: 1 },
  ]);
  assert.equal(groups.length, 2);
  assert.deepEqual(groups.find((g) => g.supplierId === 7)!.lines.map((l) => l.productId), [1, 3]);
  assert.deepEqual(noSupplier, [4]);
});

/* ----------------------- integration against a scratch DB ----------------------- */

function scratchDb(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  db.exec(fs.readFileSync(path.join(process.cwd(), "src", "lib", "db", "schema.sql"), "utf8"));
  return db;
}

const SEAS = [0.6, 0.5, 0.7, 0.9, 1.0, 1.8, 2.2, 2.0, 1.6, 1.2, 1.3, 0.7];

function seed(db: DatabaseSync) {
  db.exec(`INSERT INTO categories(id, name, kind) VALUES (1,'Rotavators','machine'), (2,'Spares','part')`);
  db.exec(`INSERT INTO suppliers(id, name) VALUES (1,'Supplier A'), (2,'Supplier B')`);
  db.exec(`INSERT INTO products(id, sku, name, category_id, stock_qty, lead_time_days, safety_stock, purchase_price, supplier_id) VALUES
    (1,'R-1','Rotavator main',1, 12, 30, 5, 100000, 1),
    (2,'R-2','Rotavator rare',1, 2, 14, 1, 50000, 2),
    (3,'S-1','Never sold',2, 0, 7, 0, 100, 1)`);
  db.exec(`INSERT INTO customers(id, name, phone, district, farmer_type) VALUES
    (1,'A','1111111111','Erode','small_farmer'), (2,'B','2222222222','Salem','large_farmer')`);
  let inv = 0;
  const sale = (date: string, product: number, qty: number, cust: number, status = "paid") => {
    inv++;
    db.prepare("INSERT INTO invoices(id, no, customer_id, date, status, district, total) VALUES(?,?,?,?,?,?,?)").run(inv, `INV-${inv}`, cust, date, status, cust === 1 ? "Erode" : "Salem", qty * 100);
    db.prepare("INSERT INTO invoice_items(invoice_id, product_id, description, qty, rate, taxable) VALUES(?,?,?,?,?,?)").run(inv, product, "x", qty, 100, qty * 100);
  };
  // product 1: 35 months (2024-01 .. 2026-11) of seasonal sales; product 2: only 3 months in 2026
  for (let t = 0; t < 35; t++) {
    const y = 2024 + Math.floor(t / 12);
    const m = (t % 12) + 1;
    sale(`${y}-${String(m).padStart(2, "0")}-15`, 1, Math.round(10 * SEAS[t % 12]) + 1, t % 2 ? 1 : 2);
  }
  sale("2026-05-02", 2, 2, 1);
  sale("2026-08-02", 2, 3, 2);
  sale("2026-10-02", 2, 1, 1);
  sale("2026-12-03", 1, 40, 1); // current (incomplete) month: must be ignored
  sale("2026-06-10", 1, 99, 1, "cancelled"); // cancelled: must be ignored
  return db;
}

test("getMonthlySeries: zero-filled, ends at last complete month, ignores cancelled and the current month", () => {
  const db = seed(scratchDb());
  const s1 = getMonthlySeries(db as never, { scope: "product", id: 1 }, { asOf: "2026-12-22" });
  assert.equal(s1.startMonth, "2024-01");
  assert.equal(s1.endMonth, "2026-11");
  assert.equal(s1.values.length, 35);
  assert.equal(s1.values[0], Math.round(10 * SEAS[0]) + 1);
  assert.equal(s1.values[29], Math.round(10 * SEAS[5]) + 1); // 2026-06, cancelled 99 excluded
  const s2 = getMonthlySeries(db as never, { scope: "product", id: 2 }, { asOf: "2026-12-22" });
  assert.equal(s2.startMonth, "2026-05");
  assert.deepEqual(s2.values, [2, 0, 0, 3, 0, 1, 0]);
  const cat = getMonthlySeries(db as never, { scope: "category", id: 1 }, { asOf: "2026-12-22" });
  assert.equal(cat.values[29], s1.values[29]);
  const region = getMonthlySeries(db as never, { scope: "product", id: 1, region: "Erode" }, { asOf: "2026-12-22" });
  assert.ok(region.values.reduce((a, b) => a + b, 0) < s1.values.reduce((a, b) => a + b, 0));
  assert.equal(getMonthlySeries(db as never, { scope: "product", id: 3 }, { asOf: "2026-12-22" }).values.length, 0);
});

test("breakdown profiles", () => {
  const months = ["2024-11", "2024-12", "2025-01", "2025-04", "2025-06"];
  const values = [1, 2, 3, 4, 5];
  const mp = monthProfile(months, values);
  assert.equal(mp[10].total, 1); // Nov
  assert.equal(mp[0].avg, 3);
  const sp = seasonProfile(months, values);
  assert.equal(sp.find((s) => s.season === "Rabi")!.total, 6); // Nov, Dec, Jan
  assert.equal(sp.find((s) => s.season === "Zaid")!.total, 4);
  assert.equal(sp.find((s) => s.season === "Kharif")!.total, 5);
  const db = seed(scratchDb());
  const b = getBreakdowns(db as never, { scope: "category", id: 1 }, { asOf: "2026-12-22" });
  assert.deepEqual(b.byRegion.map((r) => r.label).sort(), ["Erode", "Salem"]);
  assert.equal(b.byYear.length, 3);
  assert.equal(b.bySegment.length, 2);
});

test("runForecast persists and reloads; reorder uses product vs category-share basis", () => {
  const db = seed(scratchDb());
  const run = runForecast(db as never, { scope: "product", id: 1, horizon: 6, asOf: "2026-12-22" });
  assert.equal(run.trainEndMonth, "2026-11");
  assert.equal(run.futureMonths[0], "2026-12");
  assert.equal(run.forecast.length, 6);
  assert.ok(run.selected);
  db.exec("INSERT INTO users(id, name, email, password_hash, role) VALUES (1,'U','u@x.in','h','admin')");
  const id = saveForecastRun(db as never, run, 1);
  const back = loadForecastRun(db as never, id)!;
  assert.equal(back.selected, run.selected);
  assert.deepEqual(back.forecast, run.forecast);
  assert.equal(back.history.values.length, 35);
  assert.equal(back.models.length, 5);

  db.exec("INSERT INTO purchase_orders(id, no, supplier_id, date, status) VALUES (1,'PO-X',1,'2026-12-01','ordered'), (2,'PO-D',1,'2026-12-01','draft')");
  db.exec("INSERT INTO purchase_items(po_id, product_id, qty, unit_cost) VALUES (1,1,5,100), (2,1,50,100)");
  const items = getReorderRecommendations(db as never, { asOf: "2026-12-22" });
  assert.equal(items.length, 3);
  const main = items.find((i) => i.productId === 1)!;
  assert.equal(main.basis, "product");
  assert.equal(main.incoming, 5); // draft PO not counted
  assert.equal(main.stock, 12);
  const check = computeReorder({ forecastMonthly: main.forecastMonthly, leadTimeDays: 30, safetyStock: 5, stock: 12, incoming: 5 });
  assert.equal(main.recommended, check.recommended);
  const rare = items.find((i) => i.productId === 2)!;
  assert.equal(rare.basis, "category_share");
  assert.ok(rare.share > 0 && rare.share < 0.1);
  const never = items.find((i) => i.productId === 3)!;
  assert.equal(never.basis, "none");
  assert.equal(never.status, "sufficient");
  const sum = getReorderSummary(db as never, { asOf: "2026-12-22" });
  assert.equal(sum.sufficient + sum.reorderSoon + sum.critical, 3);
});

test("createDraftPurchaseOrders makes one draft PO per supplier from the recommendation source", () => {
  const db = seed(scratchDb());
  let n = 0;
  const made = createDraftPurchaseOrders(
    db as never,
    [
      { supplierId: 1, lines: [{ productId: 1, qty: 3, unitCost: 1000, leadTimeDays: 30 }, { productId: 3, qty: 10, unitCost: 100, leadTimeDays: 7 }] },
      { supplierId: 2, lines: [{ productId: 2, qty: 1, unitCost: 500, leadTimeDays: 14 }] },
    ],
    () => `PO-2026-${String(++n).padStart(4, "0")}`,
    "2026-12-22",
  );
  assert.equal(made.length, 2);
  assert.equal(made[0].total, 4000);
  const po = db.prepare("SELECT * FROM purchase_orders WHERE id = ?").get(made[0].id) as Record<string, unknown>;
  assert.equal(po.status, "draft");
  assert.equal(po.source, "reorder_recommendation");
  assert.equal(po.expected_date, "2027-01-21");
  assert.equal((db.prepare("SELECT COUNT(*) AS c FROM purchase_items").get() as { c: number }).c, 3);
});
