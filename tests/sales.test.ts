import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { register } from "node:module";

// Private database + loader that maps "@/..." to src/ and stubs "server-only" (Next provides both at build time).
const dbFile = path.join(os.tmpdir(), `erp-sales-${process.pid}.db`);
process.env.ERP_DB_PATH = dbFile;

const srcDir = path.resolve(import.meta.dirname, "..", "src");
const hooks = `
import path from "node:path";
import fs from "node:fs";
import { pathToFileURL, fileURLToPath } from "node:url";
const SRC = ${JSON.stringify(srcDir)};
function tryFile(base) {
  for (const c of [base + ".ts", base + ".tsx", path.join(base, "index.ts"), base]) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  }
  return null;
}
export async function resolve(spec, ctx, next) {
  if (spec === "server-only") return { url: "data:text/javascript,", shortCircuit: true };
  if (spec.startsWith("@/")) {
    const f = tryFile(path.join(SRC, spec.slice(2)));
    if (f) return { url: pathToFileURL(f).href, shortCircuit: true };
  }
  if ((spec.startsWith("./") || spec.startsWith("../")) && ctx.parentURL && ctx.parentURL.startsWith("file:") && !path.extname(spec)) {
    const f = tryFile(path.resolve(path.dirname(fileURLToPath(ctx.parentURL)), spec));
    if (f) return { url: pathToFileURL(f).href, shortCircuit: true };
  }
  return next(spec, ctx);
}
`;
register("data:text/javascript," + encodeURIComponent(hooks));

type Db = import("@/lib/db").DB;
let db: Db;
let sales: typeof import("@/lib/sales");
let tx: <T>(fn: () => T) => T;
let q: {
  all: typeof import("@/lib/db").all;
  get: typeof import("@/lib/db").get;
  run: typeof import("@/lib/db").run;
};

const tag = `${process.pid}${Date.now() % 100000}`;
let userId = 0;
let custTN = 0; // same state as dealer -> CGST + SGST
let custKA = 0; // other state -> IGST
let part = 0;
let machine = 0;
let unitA = 0;
let unitB = 0;

before(async () => {
  const dbm = await import("@/lib/db");
  db = dbm.getDb();
  await dbm.initDb().catch(() => undefined); // other modules' seeds are not under test here
  q = { all: dbm.all, get: dbm.get, run: dbm.run };
  tx = (fn) => dbm.withTransaction(db, fn);
  sales = await import("@/lib/sales");
  const settings = await import("@/lib/settings");
  settings.setSetting(db, "dealer_state", "Tamil Nadu");

  userId = q.run(db, "INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,?)", "Tester", `t${tag}@x.test`, "x", "admin").lastInsertRowid;
  q.run(db, "INSERT OR IGNORE INTO categories(name, kind) VALUES('ZZ Test Machines','machine')");
  q.run(db, "INSERT OR IGNORE INTO categories(name, kind) VALUES('ZZ Test Parts','part')");
  const cm = q.get<{ id: number }>(db, "SELECT id FROM categories WHERE name='ZZ Test Machines'")!.id;
  const cp = q.get<{ id: number }>(db, "SELECT id FROM categories WHERE name='ZZ Test Parts'")!.id;
  part = q.run(
    db,
    "INSERT INTO products(sku,name,category_id,base_price,gst_rate,hsn,serialized,stock_qty) VALUES(?,?,?,?,?,?,0,?)",
    `ZP-${tag}`, "Test oil filter", cp, 500_00, 18, "8421", 10,
  ).lastInsertRowid;
  machine = q.run(
    db,
    "INSERT INTO products(sku,name,category_id,base_price,gst_rate,hsn,serialized,stock_qty,warranty_months) VALUES(?,?,?,?,?,?,1,?,?)",
    `ZM-${tag}`, "Test tractor 50HP", cm, 600000_00, 12, "8701", 2, 24,
  ).lastInsertRowid;
  unitA = q.run(db, "INSERT INTO machine_units(product_id, chassis_no, engine_no) VALUES(?,?,?)", machine, `CH-A-${tag}`, "EN-A").lastInsertRowid;
  unitB = q.run(db, "INSERT INTO machine_units(product_id, chassis_no, engine_no) VALUES(?,?,?)", machine, `CH-B-${tag}`, "EN-B").lastInsertRowid;
  custTN = q.run(db, "INSERT INTO customers(name, phone, state, district) VALUES(?,?,?,?)", "TN Farmer", `9${tag}1`, "Tamil Nadu", "Salem").lastInsertRowid;
  custKA = q.run(db, "INSERT INTO customers(name, phone, state, district) VALUES(?,?,?,?)", "KA Farmer", `9${tag}2`, "Karnataka", "Mysuru").lastInsertRowid;
});

after(() => {
  try {
    db.close();
  } catch {
    /* already closed */
  }
  for (const suffix of ["", "-wal", "-shm"]) {
    try {
      fs.rmSync(dbFile + suffix, { force: true });
    } catch {
      /* best effort cleanup */
    }
  }
});

const stock = (id: number) => q.get<{ stock_qty: number }>(db, "SELECT stock_qty FROM products WHERE id = ?", id)!.stock_qty;
const unitStatus = (id: number) => q.get<{ status: string }>(db, "SELECT status FROM machine_units WHERE id = ?", id)!.status;

test("intra-state invoice splits CGST/SGST, takes stock, numbers INV-YYYY-nnnn, copies district", () => {
  const r = tx(() =>
    sales.createInvoiceCore(db, { customerId: custTN, date: "2026-03-10", lines: [{ productId: part, qty: 2 }], userId }),
  );
  assert.match(r.no, /^INV-2026-\d{4}$/);
  assert.equal(r.isIgst, false);
  const inv = sales.getInvoiceById(db, r.id)!;
  assert.equal(inv.taxable, 1000_00);
  assert.equal(inv.cgst, 90_00);
  assert.equal(inv.sgst, 90_00);
  assert.equal(inv.igst, 0);
  assert.equal(inv.total, 1180_00);
  assert.equal(inv.district, "Salem");
  assert.equal(inv.status, "unpaid");
  assert.equal(inv.items[0].hsn, "8421");
  assert.equal(stock(part), 8);
  const mv = q.get<{ qty_delta: number; type: string; ref_type: string; ref_id: number }>(db, "SELECT * FROM stock_movements WHERE ref_id = ? AND ref_type = 'invoice'", r.id)!;
  assert.deepEqual([mv.qty_delta, mv.type], [-2, "sale"]);
});

test("inter-state invoice uses IGST only; discount reduces taxable value", () => {
  const r = tx(() =>
    sales.createInvoiceCore(db, { customerId: custKA, lines: [{ productId: part, qty: 1, rate: 1000_00, discount: 200_00 }], userId }),
  );
  const inv = sales.getInvoiceById(db, r.id)!;
  assert.equal(inv.is_igst, 1);
  assert.equal(inv.taxable, 800_00);
  assert.equal(inv.igst, 144_00);
  assert.equal(inv.cgst + inv.sgst, 0);
  assert.equal(inv.total, 944_00);
  assert.equal(stock(part), 7);
});

test("insufficient stock rolls the whole invoice back", () => {
  const before = q.get<{ n: number }>(db, "SELECT COUNT(*) AS n FROM invoices")!.n;
  assert.throws(
    () => tx(() => sales.createInvoiceCore(db, { customerId: custTN, lines: [{ productId: part, qty: 999 }], userId })),
    /Insufficient stock/,
  );
  assert.equal(q.get<{ n: number }>(db, "SELECT COUNT(*) AS n FROM invoices")!.n, before);
  assert.equal(stock(part), 7);
});

test("serialized machines need a unit, qty 1 and an in-stock unit", () => {
  assert.throws(() => tx(() => sales.createInvoiceCore(db, { customerId: custTN, lines: [{ productId: machine, qty: 1 }], userId })), /chassis/);
  assert.throws(
    () => tx(() => sales.createInvoiceCore(db, { customerId: custTN, lines: [{ productId: machine, qty: 2, machineUnitId: unitA }], userId })),
    /one line per machine/,
  );
  assert.throws(
    () =>
      tx(() =>
        sales.createInvoiceCore(db, {
          customerId: custTN,
          lines: [{ productId: machine, machineUnitId: unitA, qty: 1 }, { productId: machine, machineUnitId: unitA, qty: 1 }],
          userId,
        }),
      ),
    /more than once/,
  );
  assert.equal(unitStatus(unitA), "in_stock");
});

test("finance sale needs a provider; loan cannot exceed total", () => {
  const base = { customerId: custTN, lines: [{ productId: part, qty: 1 }], saleType: "finance" as const, userId };
  assert.throws(() => tx(() => sales.createInvoiceCore(db, { ...base, loanAmount: 100_00 })), /finance provider/);
  assert.throws(() => tx(() => sales.createInvoiceCore(db, { ...base, financeProvider: "HDFC", loanAmount: 9999_00 })), /Loan amount/);
});

test("payments: partial -> paid, over-balance rejected, cancelled blocked", () => {
  const inv = tx(() => sales.createInvoiceCore(db, { customerId: custTN, lines: [{ productId: part, qty: 1 }], userId }));
  assert.equal(inv.total, 590_00);
  const p1 = tx(() => sales.recordPaymentCore(db, { invoiceId: inv.id, amount: 200_00, mode: "cash", userId }));
  assert.equal(p1.status, "partial");
  assert.equal(p1.balance, 390_00);
  assert.throws(() => tx(() => sales.recordPaymentCore(db, { invoiceId: inv.id, amount: 400_00, mode: "upi", userId })), /exceeds the balance/);
  assert.throws(() => tx(() => sales.recordPaymentCore(db, { invoiceId: inv.id, amount: 0, mode: "upi", userId })), /greater than zero/);
  const p2 = tx(() => sales.recordPaymentCore(db, { invoiceId: inv.id, amount: 390_00, mode: "bank", refNo: "UTR1", userId }));
  assert.equal(p2.status, "paid");
  const d = sales.getInvoiceById(db, inv.id)!;
  assert.equal(d.paid, 590_00);
  assert.equal(d.balance, 0);
  assert.equal(d.payments.length, 2);
  assert.throws(() => tx(() => sales.cancelInvoiceCore(db, inv.id, userId)), /payments recorded/);
});

test("delivery creates a warranty for the serialized unit; cannot deliver twice", () => {
  const inv = tx(() =>
    sales.createInvoiceCore(db, { customerId: custTN, date: "2026-01-31", lines: [{ productId: machine, machineUnitId: unitA, qty: 1 }], userId }),
  );
  assert.equal(unitStatus(unitA), "sold");
  assert.equal(stock(machine), 1);
  const r = tx(() => sales.markDeliveredCore(db, inv.id, "2026-02-01"));
  assert.equal(r.warranties, 1);
  const w = q.get<{ start: string; end: string; invoice_id: number }>(db, "SELECT * FROM warranties WHERE machine_unit_id = ?", unitA)!;
  assert.deepEqual([w.start, w.end, w.invoice_id], ["2026-02-01", "2028-02-01", inv.id]);
  assert.equal(sales.getInvoiceById(db, inv.id)!.delivery_status, "delivered");
  assert.throws(() => tx(() => sales.markDeliveredCore(db, inv.id)), /already marked delivered/);
  assert.throws(() => tx(() => sales.cancelInvoiceCore(db, inv.id, userId)), /delivered/);
});

test("addMonths clamps to month end", () => {
  assert.equal(sales.addMonths("2026-01-31", 1), "2026-02-28");
  assert.equal(sales.addMonths("2024-01-31", 1), "2024-02-29");
  assert.equal(sales.addMonths("2026-11-15", 3), "2027-02-15");
});

test("cancel restores stock; unpaid undelivered invoice only", () => {
  const stockBefore = stock(part);
  const inv = tx(() => sales.createInvoiceCore(db, { customerId: custTN, lines: [{ productId: part, qty: 3 }], userId }));
  assert.equal(stock(part), stockBefore - 3);
  tx(() => sales.cancelInvoiceCore(db, inv.id, userId));
  assert.equal(stock(part), stockBefore);
  assert.equal(sales.getInvoiceById(db, inv.id)!.status, "cancelled");
  assert.throws(() => tx(() => sales.recordPaymentCore(db, { invoiceId: inv.id, amount: 100, mode: "cash", userId })), /cancelled/);
  assert.throws(() => tx(() => sales.cancelInvoiceCore(db, inv.id, userId)), /already cancelled/);
});

test("quotation -> order (reserves unit) -> invoice -> cancel invoice re-reserves; enquiry marked won", () => {
  const enq = q.run(db, "INSERT INTO enquiries(customer_id, product_id, status) VALUES(?,?, 'new')", custKA, machine).lastInsertRowid;
  const qt = tx(() =>
    sales.createQuotationCore(db, {
      customerId: custKA,
      status: "sent",
      lines: [{ productId: machine, machineUnitId: unitB, qty: 1 }],
      enquiryId: enq,
      userId,
    }),
  );
  assert.match(qt.no, /^QT-\d{4}-\d{4}$/);
  assert.equal(q.get<{ status: string }>(db, "SELECT status FROM enquiries WHERE id = ?", enq)!.status, "quoted");
  assert.equal(unitStatus(unitB), "in_stock"); // quotations do not reserve

  assert.throws(() => tx(() => sales.updateQuotationCore(db, qt.id, { customerId: custKA, lines: [{ productId: part, qty: 1 }] })), /Only draft/);

  tx(() => sales.setQuotationStatusCore(db, qt.id, "accepted"));
  const order = tx(() => sales.convertQuotationToOrderCore(db, qt.id, userId));
  assert.match(order.no, /^SO-\d{4}-\d{4}$/);
  assert.equal(sales.getQuotationById(db, qt.id)!.status, "converted");
  assert.throws(() => tx(() => sales.convertQuotationToOrderCore(db, qt.id, userId)), /cannot be converted/);
  assert.throws(() => tx(() => sales.createInvoiceCore(db, { customerId: custKA, orderId: order.id, lines: [{ productId: part, qty: 1 }], userId })), /Confirm the sales order/);

  const c = tx(() => sales.confirmOrderCore(db, order.id));
  assert.equal(c.reserved, 1);
  assert.equal(unitStatus(unitB), "reserved");
  assert.equal(sales.getOrderById(db, order.id)!.status, "confirmed");

  const o = sales.getOrderById(db, order.id)!;
  const inv = tx(() =>
    sales.createInvoiceCore(db, { customerId: custKA, orderId: order.id, lines: sales.itemsToLines(o.items), userId }),
  );
  assert.equal(unitStatus(unitB), "sold");
  assert.equal(stock(machine), 0);
  assert.equal(sales.getOrderById(db, order.id)!.status, "invoiced");
  assert.equal(q.get<{ status: string }>(db, "SELECT status FROM enquiries WHERE id = ?", enq)!.status, "won");
  const detail = sales.getInvoiceById(db, inv.id)!;
  assert.equal(detail.is_igst, 1);
  assert.equal(detail.order_no, order.no);
  assert.equal(detail.quotation_no, qt.no);
  assert.equal(detail.items[0].chassis_no, `CH-B-${tag}`);

  tx(() => sales.cancelInvoiceCore(db, inv.id, userId));
  assert.equal(stock(machine), 1);
  assert.equal(unitStatus(unitB), "reserved");
  assert.equal(sales.getOrderById(db, order.id)!.status, "confirmed");

  tx(() => sales.cancelOrderCore(db, order.id));
  assert.equal(unitStatus(unitB), "in_stock");
  assert.equal(sales.getQuotationById(db, qt.id)!.status, "accepted");
});

test("draft quotation can be edited and recomputed; list filters work", () => {
  const qt = tx(() => sales.createQuotationCore(db, { customerId: custTN, lines: [{ productId: part, qty: 1 }], userId }));
  tx(() => sales.updateQuotationCore(db, qt.id, { customerId: custKA, lines: [{ productId: part, qty: 4, rate: 100_00 }], userId }));
  const d = sales.getQuotationById(db, qt.id)!;
  assert.equal(d.is_igst, 1);
  assert.equal(d.igst, 72_00);
  assert.equal(d.total, 472_00);
  assert.equal(d.items.length, 1);
  assert.equal(sales.listQuotations(db, { q: qt.no }).total, 1);
  assert.equal(sales.listQuotations(db, { status: "draft", q: "KA Farmer" }).rows.some((r) => r.id === qt.id), true);
  assert.equal(sales.listInvoices(db, { customerId: custKA }).rows.every((r) => r.customer_id === custKA), true);
});

test("list and picker queries run and never expose cost fields", () => {
  const orders = sales.listOrders(db, { q: "SO-", status: "confirmed" });
  assert.ok(Array.isArray(orders.rows));
  const pays = sales.listPayments(db, { q: "UTR1", mode: "bank", from: "2020-01-01", to: "2099-01-01" });
  assert.ok(pays.total >= 1);
  assert.equal(pays.sumAmount >= 390_00, true);
  assert.ok(sales.listOpenInvoices(db).every((i) => i.balance > 0));
  const data = sales.getEditorData(db, [unitA]);
  assert.ok(data.units.some((u) => u.id === unitA)); // included explicitly even though sold
  assert.equal(data.dealerState, "Tamil Nadu");
  for (const p of data.products) assert.equal("purchase_price" in p, false);
  for (const u of data.units) assert.equal("cost" in u, false);
  assert.equal(sales.getDealerProfile(db).state, "Tamil Nadu");
  const csvRows = sales.listInvoices(db, { status: "paid", from: "2026-01-01", delivery: "pending", pageSize: 20000 });
  assert.ok(csvRows.rows.every((r) => r.status === "paid"));
});

test("loan + subsidy together cannot exceed the invoice total", () => {
  const base = { customerId: custTN, lines: [{ productId: part, qty: 1 }], saleType: "finance" as const, financeProvider: "HDFC", userId };
  assert.throws(
    () => tx(() => sales.createInvoiceCore(db, { ...base, loanAmount: 400_00, subsidyAmount: 400_00 })),
    /Loan amount plus subsidy/,
  );
  const ok = tx(() => sales.createInvoiceCore(db, { ...base, loanAmount: 300_00, subsidyAmount: 290_00 }));
  assert.equal(ok.total, 590_00);
});

test("invoice with sales returns cannot be cancelled; releaseUnit only works on sold units", async () => {
  const inventory = await import("@/lib/inventory/service");
  const stockMod = await import("@/lib/db/stock");
  const inv = tx(() => sales.createInvoiceCore(db, { customerId: custTN, lines: [{ productId: part, qty: 3 }], userId }));
  const before = stock(part);
  tx(() => inventory.recordSalesReturn(db, { invoiceId: inv.id, productId: part, machineUnitId: null, qty: 1, reason: "Wrong fit" }, userId));
  assert.equal(stock(part), before + 1);
  assert.throws(() => tx(() => sales.cancelInvoiceCore(db, inv.id, userId)), /sales returns/);
  assert.equal(stock(part), before + 1);
  assert.equal(sales.getInvoiceById(db, inv.id)!.status, "unpaid");

  const unitId = q.run(db, "INSERT INTO machine_units(product_id, chassis_no, engine_no) VALUES(?,?,?)", machine, `CH-R-${tag}`, "EN-R").lastInsertRowid;
  assert.throws(() => stockMod.releaseUnit(db, unitId), /not marked sold/);
  assert.equal(unitStatus(unitId), "in_stock");
  stockMod.markUnitSold(db, unitId);
  stockMod.releaseUnit(db, unitId);
  assert.equal(unitStatus(unitId), "in_stock");
});

test("sales returns net out of reports, forecasting series, receivables and machine ownership", async () => {
  const inventory = await import("@/lib/inventory/service");
  const repSales = await import("@/lib/reports/sales");
  const receivables = await import("@/lib/accounts/receivables");
  const fdata = await import("@/lib/forecasting/data");
  const svcJobs = await import("@/lib/service/jobs");
  const svcQueries = await import("@/lib/service/queries");
  const { todayISO } = await import("@/lib/dates");
  const today = todayISO();
  const cat = q.get<{ id: number }>(db, "SELECT id FROM categories WHERE name='ZZ Test Parts'")!.id;
  const catM = q.get<{ id: number }>(db, "SELECT id FROM categories WHERE name='ZZ Test Machines'")!.id;
  const cust = q.run(db, "INSERT INTO customers(name, phone, state, district) VALUES(?,?,?,?)", "Return Farmer", `8${tag}1`, "Tamil Nadu", "Theni").lastInsertRowid;
  const cust2 = q.run(db, "INSERT INTO customers(name, phone, state, district) VALUES(?,?,?,?)", "Second Farmer", `8${tag}2`, "Tamil Nadu", "Theni").lastInsertRowid;

  // non-serialized: 4 sold, 1 returned
  const p = q.run(
    db,
    "INSERT INTO products(sku,name,category_id,base_price,gst_rate,hsn,serialized,stock_qty) VALUES(?,?,?,?,?,?,0,?)",
    `ZR-${tag}`, "Return test belt", cat, 1000_00, 18, "8483", 10,
  ).lastInsertRowid;
  const inv = tx(() => sales.createInvoiceCore(db, { customerId: cust, date: today, lines: [{ productId: p, qty: 4 }], userId }));
  assert.equal(inv.total, 4720_00);
  const range = { from: today, to: today };
  const rowOf = () => repSales.salesByProduct(db, range).find((r) => r.productId === p)!;
  assert.deepEqual([rowOf().units, rowOf().revenue], [4, 4720_00]);
  const sumBefore = repSales.salesSummary(db, range);
  const seriesEnd = today.slice(0, 7);
  const monthQty = () => {
    const s = fdata.getMonthlySeries(db, { scope: "product", id: p }, { endMonth: seriesEnd });
    return s.values[s.values.length - 1];
  };
  assert.equal(monthQty(), 4);

  tx(() => inventory.recordSalesReturn(db, { invoiceId: inv.id, productId: p, machineUnitId: null, qty: 1, reason: "Wrong size" }, userId));
  assert.deepEqual([rowOf().units, rowOf().revenue], [3, 3540_00]);
  const sumAfter = repSales.salesSummary(db, range);
  assert.equal(sumAfter.units, sumBefore.units - 1);
  assert.equal(sumAfter.total, sumBefore.total - 1180_00);
  assert.equal(sumAfter.outstanding, sumBefore.outstanding - 1180_00);
  assert.equal(repSales.salesByMonth(db, range).reduce((a, m) => a + m.revenue, 0), sumAfter.total);
  assert.equal(repSales.salesByCategory(db, range).find((c) => c.category === "ZZ Test Parts")!.units >= 3, true);
  assert.equal(monthQty(), 3);
  const owed = receivables.getReceivablesSummary(db).customers.find((c) => c.customerId === cust)!;
  assert.equal(owed.outstanding, 3540_00);
  assert.equal(owed.invoices[0].total, 4720_00); // invoice total itself is unchanged
  // returning more value than is outstanding never goes below zero
  tx(() => inventory.recordSalesReturn(db, { invoiceId: inv.id, productId: p, machineUnitId: null, qty: 3, reason: "All back" }, userId));
  assert.equal(receivables.getReceivablesSummary(db).customers.some((c) => c.customerId === cust), false);

  // serialized: a returned machine is no longer the original customer's, and moves to the next buyer
  const m = q.run(
    db,
    "INSERT INTO products(sku,name,category_id,base_price,gst_rate,hsn,serialized,stock_qty,warranty_months) VALUES(?,?,?,?,?,?,1,?,?)",
    `ZQ-${tag}`, "Return test tractor", catM, 500000_00, 12, "8701", 3, 12,
  ).lastInsertRowid;
  const unit = q.run(db, "INSERT INTO machine_units(product_id, chassis_no, engine_no) VALUES(?,?,?)", m, `CH-O-${tag}`, "EN-O").lastInsertRowid;
  const mi = tx(() => sales.createInvoiceCore(db, { customerId: cust, date: today, lines: [{ productId: m, machineUnitId: unit, qty: 1 }], userId }));
  const owns = (c: number) => svcJobs.unitsOfCustomer(db, c).some((u) => u.id === unit);
  const due = () => svcQueries.listServiceDue(db, { scope: "all" }).filter((r) => r.machine_unit_id === unit);
  assert.equal(owns(cust), true);
  assert.equal(due().length, 1);
  assert.equal(due()[0].customer_id, cust);
  tx(() => inventory.recordSalesReturn(db, { invoiceId: mi.id, productId: m, machineUnitId: unit, qty: 1, reason: "Defective" }, userId));
  assert.equal(owns(cust), false);
  assert.equal(due().length, 0);
  tx(() => sales.createInvoiceCore(db, { customerId: cust2, date: today, lines: [{ productId: m, machineUnitId: unit, qty: 1 }], userId }));
  assert.equal(owns(cust), false);
  assert.equal(owns(cust2), true);
  assert.deepEqual(due().map((r) => r.customer_id), [cust2]);
});

test("local-date helpers and warranty check use the local calendar day", async () => {
  const { localDateOf, todayISO } = await import("@/lib/dates");
  const now = new Date();
  assert.equal(localDateOf(now.toISOString()), todayISO(now));
  assert.equal(localDateOf("2026-03-05"), "2026-03-05");
  // SQLite buckets the same UTC timestamp by the machine's local day, matching JS
  const sqlDay = q.get<{ d: string; m: string }>(db, "SELECT date(?, 'localtime') AS d, strftime('%Y-%m', ?, 'localtime') AS m", now.toISOString(), now.toISOString())!;
  assert.equal(sqlDay.d, todayISO(now));
  assert.equal(sqlDay.m, todayISO(now).slice(0, 7));
  // a job opened "now" with today's local-date warranty still counts as under warranty on its last day
  const svc = await import("@/lib/service/jobs");
  const w = q.run(db, "INSERT INTO machine_units(product_id, chassis_no, engine_no) VALUES(?,?,?)", machine, `CH-W-${tag}`, "EN-W").lastInsertRowid;
  q.run(db, "INSERT INTO warranties(machine_unit_id, invoice_id, start, end) VALUES(?,?,?,?)", w, 1, "2020-01-01", todayISO(now));
  assert.ok(svc.findActiveWarranty(db, w, localDateOf(now.toISOString())));
});

test("price floor: staff roles get at most MAX_DISCOUNT_PCT_STAFF off base price; rate must be above 0 for everyone", () => {
  assert.equal(sales.MAX_DISCOUNT_PCT_STAFF, 5);
  const quote = (role: "sales" | "manager" | undefined, line: { rate?: number; discount?: number }) =>
    tx(() => sales.createQuotationCore(db, { customerId: custTN, lines: [{ productId: part, qty: 2, ...line }], userId, actorRole: role }));

  // base price is 500.00; exactly 5% below is allowed for staff, one paisa more is not
  assert.ok(quote("sales", { discount: 50_00 }).id);
  assert.ok(quote("sales", { rate: 475_00 }).id);
  assert.throws(() => quote("sales", { discount: 50_02 }), (e: unknown) => /5% below/.test((e as Error).message) && !!(e as { fieldErrors?: Record<string, string> }).fieldErrors?.lines);
  assert.throws(() => quote("sales", { rate: 474_99 }), /5% below/);
  assert.throws(() => quote("sales", { rate: 400_00, discount: 10_00 }), /5% below/);
  // raising the price is always fine
  assert.ok(quote("sales", { rate: 900_00 }).id);

  // roles with catalog.edit and direct library callers are unrestricted (apart from rate > 0)
  assert.ok(quote("manager", { rate: 100_00 }).id);
  assert.ok(quote(undefined, { rate: 1_00 }).id);
  for (const role of ["sales", "manager", undefined] as const) {
    assert.throws(() => quote(role, { rate: 0 }), /rate must be greater than 0/);
  }

  // invoices: rejected before any stock moves
  const before = stock(part);
  assert.throws(
    () => tx(() => sales.createInvoiceCore(db, { customerId: custTN, lines: [{ productId: part, qty: 1, discount: 100_00 }], userId, actorRole: "sales" })),
    /5% below/,
  );
  assert.equal(stock(part), before);
  const ok = tx(() => sales.createInvoiceCore(db, { customerId: custTN, lines: [{ productId: part, qty: 1, discount: 25_00 }], userId, actorRole: "sales" }));
  assert.ok(ok.id);
  assert.equal(stock(part), before - 1);

  // editing a draft is checked too
  const draft = quote("manager", {});
  assert.throws(
    () => tx(() => sales.updateQuotationCore(db, draft.id, { customerId: custTN, lines: [{ productId: part, qty: 1, rate: 300_00 }], actorRole: "sales" })),
    /5% below/,
  );
});
