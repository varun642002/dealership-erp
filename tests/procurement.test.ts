import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { register } from "node:module";
import { DatabaseSync } from "node:sqlite";

// Private database: schema + one user (so the app's auto-seed is skipped), then master + accounts seeds are applied by hand.
const dbFile = path.join(os.tmpdir(), `erp-procurement-${process.pid}.db`);
for (const s of ["", "-wal", "-shm"]) fs.rmSync(dbFile + s, { force: true });
{
  const d = new DatabaseSync(dbFile);
  d.exec(fs.readFileSync(path.join(process.cwd(), "src", "lib", "db", "schema.sql"), "utf8"));
  d.exec("INSERT INTO users(name,email,password_hash,role) VALUES('Admin','admin@t.in','x','admin'),('Acc','acc@t.in','x','accounts')");
  d.exec("INSERT INTO settings(key,value) VALUES('dealer_state','Tamil Nadu')");
  d.close();
}
process.env.ERP_DB_PATH = dbFile;

// Resolve the "@/" alias, extensionless relative imports and the Next-only "server-only" marker for plain node.
const hooks = `
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
let root = "";
export function initialize(data) { root = data.root; }
export async function resolve(spec, ctx, next) {
  if (spec === "server-only") return { url: "data:text/javascript,export default 1;", shortCircuit: true };
  let target = null;
  if (spec.startsWith("@/")) target = path.join(root, "src", spec.slice(2));
  else if ((spec.startsWith("./") || spec.startsWith("../")) && ctx.parentURL?.startsWith("file:") && !path.extname(spec))
    target = path.resolve(path.dirname(fileURLToPath(ctx.parentURL)), spec);
  if (target) {
    for (const c of [target + ".ts", path.join(target, "index.ts")]) {
      if (fs.existsSync(c) && fs.statSync(c).isFile()) return { url: pathToFileURL(c).href, shortCircuit: true };
    }
  }
  return next(spec, ctx);
}
`;
register("data:text/javascript," + encodeURIComponent(hooks), { parentURL: import.meta.url, data: { root: process.cwd() } });

const { getDb, all, get, run, withTransaction } = await import("../src/lib/db/index.ts");
const { UserError } = await import("../src/lib/errors.ts");
const P = await import("../src/lib/procurement/index.ts");
const A = await import("../src/lib/accounts/index.ts");
const { seed: seedMaster } = await import("../src/lib/db/seed/master.ts");
const { seed: seedAccounts } = await import("../src/lib/db/seed/accounts.ts");
const { todayISO, addDays } = await import("../src/lib/dates.ts");

const db = getDb();
await new Promise((r) => setTimeout(r, 50));
db.exec("BEGIN IMMEDIATE");
await seedMaster(db);
await seedAccounts(db);
db.exec("COMMIT");

const productId = (sku: string) => get<{ id: number }>(db, "SELECT id FROM products WHERE sku = ?", sku)!.id;
const stock = (sku: string) => get<{ stock_qty: number }>(db, "SELECT stock_qty FROM products WHERE sku = ?", sku)!.stock_qty;
const supplierOf = (sku: string) => get<{ supplier_id: number }>(db, "SELECT supplier_id FROM products WHERE sku = ?", sku)!.supplier_id;
const adminId = 1;

function expectUserError(fn: () => unknown, re?: RegExp) {
  assert.throws(fn, (e: unknown) => e instanceof UserError && (!re || re.test(e.message)));
}

test.after(() => {
  try {
    db.close();
    for (const s of ["", "-wal", "-shm"]) fs.rmSync(dbFile + s, { force: true });
  } catch {
    /* best effort */
  }
});

test("accounts seed: ~40-60 expenses within 24 months, none in the future; historical POs consistent", () => {
  const e = get<{ n: number; lo: string; hi: string }>(db, "SELECT COUNT(*) AS n, MIN(date) AS lo, MAX(date) AS hi FROM expenses")!;
  assert.ok(e.n >= 38 && e.n <= 60, `expense count ${e.n}`);
  assert.ok(e.hi <= todayISO());
  assert.ok(e.lo >= addDays(todayISO(), -24 * 31));
  const cats = new Set(all<{ category: string }>(db, "SELECT DISTINCT category FROM expenses").map((r) => r.category));
  for (const c of ["Rent", "Salaries", "Electricity", "Transport", "Marketing"]) assert.ok(cats.has(c), c);
  assert.ok(get<{ n: number }>(db, "SELECT COUNT(*) AS n FROM purchase_orders WHERE status = 'received'")!.n >= 6);
  for (const po of all<{ id: number; paid: number }>(db, "SELECT id, paid FROM purchase_orders")) {
    const s = get<{ s: number }>(db, "SELECT COALESCE(SUM(amount),0) AS s FROM supplier_payments WHERE po_id = ?", po.id)!.s;
    assert.equal(po.paid, s);
  }
  assert.ok(get<{ n: number }>(db, "SELECT COUNT(*) AS n FROM purchase_invoices WHERE payment_status = 'partial'")!.n >= 1);
  assert.ok(get<{ n: number }>(db, "SELECT COUNT(*) AS n FROM purchase_invoices WHERE payment_status = 'unpaid'")!.n >= 1);
  assert.ok(A.getPayablesSummary(db).total > 0);
});

test("createPurchaseOrderDraft merges duplicate lines, totals and numbers the PO", () => {
  const sup = supplierOf("IM-ROT-6");
  const r = withTransaction(db, () =>
    P.createPurchaseOrderDraft(db, {
      supplierId: sup,
      source: "reorder_recommendation",
      userId: adminId,
      lines: [
        { productId: productId("IM-ROT-6"), qty: 2, unitCost: 100_00 },
        { productId: productId("IM-ROT-6"), qty: 2, unitCost: 200_00 },
        { productId: productId("IM-CUL-9"), qty: 3, unitCost: 50_00 },
      ],
    }),
  );
  assert.match(r.no, /^PO-\d{4}-\d{4}$/);
  assert.equal(r.total, 4 * 150_00 + 3 * 50_00);
  const d = P.getPurchaseOrder(db, r.id)!;
  assert.equal(d.po.status, "draft");
  assert.equal(d.po.source, "reorder_recommendation");
  assert.equal(d.items.length, 2);
  assert.ok(d.po.expected_date && d.po.expected_date > d.po.date);
  expectUserError(() => P.createPurchaseOrderDraft(db, { supplierId: sup, lines: [] }), /at least one/i);
  expectUserError(() => P.createPurchaseOrderDraft(db, { supplierId: 9999, lines: [{ productId: 1, qty: 1, unitCost: 1 }] }), /supplier/i);
  expectUserError(() => P.createPurchaseOrderDraft(db, { supplierId: sup, lines: [{ productId: 1, qty: 0, unitCost: 1 }] }), /quantity/i);
});

test("receive: draft cannot be received, ordered adds stock once, second receipt is rejected", () => {
  const sku = "SP-FIL-OIL";
  const po = withTransaction(db, () =>
    P.createPurchaseOrderDraft(db, { supplierId: supplierOf(sku), lines: [{ productId: productId(sku), qty: 7, unitCost: 300_00 }] }),
  );
  expectUserError(() => withTransaction(db, () => P.receivePurchaseOrder(db, { poId: po.id, units: [] })), /only an ordered/i);
  withTransaction(db, () => P.markPurchaseOrdered(db, po.id));
  expectUserError(() => withTransaction(db, () => P.markPurchaseOrdered(db, po.id)), /draft/i);
  const before = stock(sku);
  const r = withTransaction(db, () => P.receivePurchaseOrder(db, { poId: po.id, units: [], userId: adminId }));
  assert.deepEqual(r, { lines: 1, units: 0 });
  assert.equal(stock(sku), before + 7);
  const mv = get<{ qty_delta: number; type: string; ref_type: string; ref_id: number }>(
    db,
    "SELECT qty_delta, type, ref_type, ref_id FROM stock_movements WHERE ref_id = ? AND ref_type = 'purchase_order'",
    po.id,
  )!;
  assert.deepEqual({ ...mv }, { qty_delta: 7, type: "purchase", ref_type: "purchase_order", ref_id: po.id });
  expectUserError(() => withTransaction(db, () => P.receivePurchaseOrder(db, { poId: po.id, units: [] })), /already been received/i);
  assert.equal(stock(sku), before + 7);
  expectUserError(() => withTransaction(db, () => P.cancelPurchaseOrder(db, po.id)), /received order cannot/i);
});

test("receive serialized: needs chassis for every unit, rejects duplicates, rolls back atomically, creates in_stock units", () => {
  const sku = "TR-SW-744";
  const pid = productId(sku);
  const po = withTransaction(db, () => {
    const r = P.createPurchaseOrderDraft(db, { supplierId: supplierOf(sku), lines: [{ productId: pid, qty: 2, unitCost: 700000_00 }] });
    P.markPurchaseOrdered(db, r.id);
    return r;
  });
  const itemId = P.getPurchaseOrder(db, po.id)!.items[0].id;
  const before = stock(sku);
  const unitsBefore = get<{ n: number }>(db, "SELECT COUNT(*) AS n FROM machine_units")!.n;

  expectUserError(() => withTransaction(db, () => P.receivePurchaseOrder(db, { poId: po.id, units: [{ itemId, chassisNo: "NEW-1" }] })), /all 2/i);
  expectUserError(
    () => withTransaction(db, () => P.receivePurchaseOrder(db, { poId: po.id, units: [{ itemId, chassisNo: "NEW-1" }, { itemId, chassisNo: "new-1" }] })),
    /more than once/i,
  );
  expectUserError(
    () => withTransaction(db, () => P.receivePurchaseOrder(db, { poId: po.id, units: [{ itemId, chassisNo: "sw744b0101" }, { itemId, chassisNo: "NEW-2" }] })),
    /already exists/i,
  );
  assert.equal(P.getPurchaseOrder(db, po.id)!.po.status, "ordered");
  assert.equal(stock(sku), before);

  const r = withTransaction(db, () =>
    P.receivePurchaseOrder(db, {
      poId: po.id,
      userId: adminId,
      units: [
        { itemId, chassisNo: "NEW-1", engineNo: "E-1", serialNo: "S-1", mfgYear: 2026 },
        { itemId, chassisNo: "NEW-2", engineNo: "E-2", mfgYear: 2026 },
      ],
    }),
  );
  assert.equal(r.units, 2);
  assert.equal(stock(sku), before + 2);
  assert.equal(get<{ n: number }>(db, "SELECT COUNT(*) AS n FROM machine_units")!.n, unitsBefore + 2);
  const u = get<{ status: string; cost: number; product_id: number; engine_no: string }>(db, "SELECT * FROM machine_units WHERE chassis_no = 'NEW-1'")!;
  assert.equal(u.status, "in_stock");
  assert.equal(u.cost, 700000_00);
  assert.equal(u.product_id, pid);
  assert.equal(u.engine_no, "E-1");
  expectUserError(() => withTransaction(db, () => P.receivePurchaseOrder(db, { poId: po.id, units: [] })), /already been received/i);
});

test("supplier invoice + payments update paid, invoice status and outstanding; overpayment is rejected", () => {
  const sku = "IM-SDR-9";
  const po = withTransaction(db, () => {
    const r = P.createPurchaseOrderDraft(db, { supplierId: supplierOf(sku), lines: [{ productId: productId(sku), qty: 5, unitCost: 1000_00 }] });
    P.markPurchaseOrdered(db, r.id);
    return r;
  });
  const today = todayISO();
  expectUserError(() => withTransaction(db, () => P.recordPurchaseInvoice(db, { poId: po.id, supplierInvoiceNo: " ", date: today, amount: 100 })), /required/i);
  const inv = withTransaction(db, () => P.recordPurchaseInvoice(db, { poId: po.id, supplierInvoiceNo: "TEST/001", date: today, amount: 5000_00 }));
  expectUserError(
    () => withTransaction(db, () => P.recordPurchaseInvoice(db, { poId: po.id, supplierInvoiceNo: "test/001", date: today, amount: 5000_00 })),
    /already recorded/i,
  );
  const status = () => get<{ payment_status: string }>(db, "SELECT payment_status FROM purchase_invoices WHERE id = ?", inv.id)!.payment_status;
  assert.equal(status(), "unpaid");
  const p1 = withTransaction(db, () => P.recordSupplierPayment(db, { poId: po.id, amount: 2000_00, mode: "bank", date: today }));
  assert.equal(p1.balance, 3000_00);
  assert.equal(status(), "partial");
  assert.equal(P.getPurchaseOrder(db, po.id)!.po.paid, 2000_00);
  expectUserError(() => withTransaction(db, () => P.recordSupplierPayment(db, { poId: po.id, amount: 3000_01, mode: "cash", date: today })), /exceeds/i);
  expectUserError(() => withTransaction(db, () => P.cancelPurchaseOrder(db, po.id)), /payments are already/i);
  withTransaction(db, () => P.recordSupplierPayment(db, { poId: po.id, amount: 3000_00, mode: "cheque", date: today }));
  assert.equal(status(), "paid");
  assert.equal(P.getPurchaseOrder(db, po.id)!.balance, 0);
  assert.equal(P.listPurchaseInvoices(db, { status: "paid", q: "TEST/001" }).length, 1);
});

test("cancel draft; payments need an ordered/received PO", () => {
  const sku = "IM-MBP-2";
  const po = withTransaction(db, () => P.createPurchaseOrderDraft(db, { supplierId: supplierOf(sku), lines: [{ productId: productId(sku), qty: 1, unitCost: 100 }] }));
  expectUserError(() => withTransaction(db, () => P.recordSupplierPayment(db, { poId: po.id, amount: 1, mode: "cash", date: todayISO() })), /ordered or received/i);
  withTransaction(db, () => P.cancelPurchaseOrder(db, po.id));
  assert.equal(P.getPurchaseOrder(db, po.id)!.po.status, "cancelled");
  expectUserError(() => withTransaction(db, () => P.markPurchaseOrdered(db, po.id)), /draft/i);
});

test("supplier list/detail expose products, history and outstanding payable", () => {
  const sup = supplierOf("SP-OIL-15W40");
  const list = P.listSuppliers(db);
  assert.equal(list.length, 4);
  const row = list.find((s) => s.id === sup)!;
  assert.ok(row.product_count > 0 && row.order_count > 0);
  const d = P.getSupplierDetail(db, sup)!;
  assert.equal(d.totals.outstanding, row.outstanding);
  assert.equal(d.totals.billed - d.totals.paid, d.totals.outstanding);
  assert.ok(d.products.some((p) => p.sku === "SP-OIL-15W40"));
  assert.equal(P.listSuppliers(db, "zzzz-none").length, 0);
});

test("expenses: create, filter by month/category, totals; invalid amount rejected; delete", () => {
  const month = "2031-03";
  withTransaction(db, () => {
    A.createExpense(db, { date: `${month}-05`, category: "Rent", amount: 10000_00, mode: "bank", note: "Mar rent", userId: adminId });
    A.createExpense(db, { date: `${month}-09`, category: "Transport", amount: 2500_00, mode: "cash" });
  });
  assert.equal(A.listExpenses(db, { month }).length, 2);
  assert.equal(A.listExpenses(db, { month, category: "Rent" }).length, 1);
  assert.equal(A.expenseTotals(db, { month }).total, 12500_00);
  expectUserError(() => A.createExpense(db, { date: `${month}-01`, category: "Rent", amount: 0, mode: "cash" }));
  const id = A.listExpenses(db, { month, category: "Transport" })[0].id;
  withTransaction(db, () => A.deleteExpense(db, id));
  assert.equal(A.listExpenses(db, { month }).length, 1);
});

function addInvoice(no: string, date: string, total: number, paid: number, status: string, customerId = 1) {
  return run(db, "INSERT INTO invoices(no, customer_id, date, total, paid, status) VALUES(?,?,?,?,?,?)", no, customerId, date, total, paid, status).lastInsertRowid;
}

test("cash book: union of receipts/expenses/supplier payments with opening and running balance", () => {
  run(db, "INSERT INTO customers(name, phone) VALUES('Test Farmer','9000000001')");
  const cust = get<{ id: number }>(db, "SELECT id FROM customers WHERE phone = '9000000001'")!.id;
  const inv = addInvoice("CB-1", "2030-05-02", 100000_00, 60000_00, "partial", cust);
  run(db, "INSERT INTO payments(invoice_id, customer_id, amount, mode, date) VALUES(?,?,?,?,?)", inv, cust, 20000_00, "cash", "2030-04-20");
  run(db, "INSERT INTO payments(invoice_id, customer_id, amount, mode, date) VALUES(?,?,?,?,?)", inv, cust, 40000_00, "upi", "2030-05-02");
  run(db, "INSERT INTO expenses(date, category, amount, mode) VALUES('2030-05-02','Rent',15000_00,'cash')");
  run(db, "INSERT INTO expenses(date, category, amount, mode) VALUES('2030-05-03','Transport',1000_00,'cash')");
  const po = get<{ id: number }>(db, "SELECT id FROM purchase_orders WHERE status = 'received' ORDER BY id LIMIT 1")!.id;
  run(db, "INSERT INTO supplier_payments(po_id, amount, mode, date) VALUES(?,?,?,?)", po, 5000_00, "bank", "2030-05-03");

  const before = A.getCashBook(db, { from: "2030-05-01", to: "2030-05-31" });
  const ledgerBefore = A.getCashBook(db, { from: "2000-01-01", to: "2030-04-30" });
  assert.equal(before.opening, ledgerBefore.totals.closing);
  assert.equal(before.entries.length, 4);
  assert.equal(before.totals.inflow, 40000_00);
  assert.equal(before.totals.outflow, 21000_00);
  assert.equal(before.totals.closing, before.opening + 19000_00);
  assert.equal(before.entries.at(-1)!.balance, before.totals.closing);
  assert.deepEqual(before.days.map((d) => d.date), ["2030-05-02", "2030-05-03"]);
  assert.equal(before.days[0].closing, before.opening + 25000_00);
  assert.equal(before.entries[0].kind, "receipt");
  assert.equal(before.entries[0].href, `/sales/invoices/${inv}`);

  const cash = A.getCashBook(db, { from: "2030-05-01", to: "2030-05-31", mode: "cash" });
  assert.equal(cash.entries.length, 2);
  assert.equal(cash.totals.inflow, 0);
  assert.equal(cash.totals.outflow, 16000_00);
});

test("receivables ageing buckets by customer; cancelled/paid invoices excluded", () => {
  run(db, "INSERT INTO customers(name, phone) VALUES('Ageing Farmer','9000000002')");
  const cust = get<{ id: number }>(db, "SELECT id FROM customers WHERE phone = '9000000002'")!.id;
  const asOf = "2032-06-30";
  addInvoice("AG-1", addDays(asOf, -10), 1000_00, 0, "unpaid", cust);
  addInvoice("AG-2", addDays(asOf, -45), 2000_00, 500_00, "partial", cust);
  addInvoice("AG-3", addDays(asOf, -75), 3000_00, 0, "unpaid", cust);
  addInvoice("AG-4", addDays(asOf, -120), 4000_00, 1000_00, "partial", cust);
  addInvoice("AG-5", addDays(asOf, -200), 9000_00, 0, "cancelled", cust);
  addInvoice("AG-6", addDays(asOf, -50), 9000_00, 9000_00, "paid", cust);
  const s = A.getReceivablesSummary(db, asOf);
  const c = s.customers.find((x) => x.customerId === cust)!;
  assert.deepEqual({ ...c.buckets }, { "0-30": 1000_00, "31-60": 1500_00, "61-90": 3000_00, "90+": 3000_00 });
  assert.equal(c.outstanding, 8500_00);
  assert.equal(c.invoices.length, 4);
  assert.equal(c.invoices[0].no, "AG-4");
  assert.equal(A.bucketFor(30), "0-30");
  assert.equal(A.bucketFor(31), "31-60");
  assert.equal(A.bucketFor(91), "90+");
  const sum = Object.values(s.buckets).reduce((a, b) => a + b, 0);
  assert.equal(sum, s.total);
});

test("payables: only received POs count, committed shows ordered value", () => {
  const s = A.getPayablesSummary(db);
  const manual = all<{ billed: number; paid: number }>(
    db,
    `SELECT ${P.PO_BILLED_EXPR} AS billed, po.paid FROM purchase_orders po WHERE po.status = 'received'`,
  ).reduce((t, r) => t + Math.max(r.billed - r.paid, 0), 0);
  assert.equal(s.total, manual);
  assert.equal(Object.values(s.buckets).reduce((a, b) => a + b, 0), s.total);
  assert.equal(s.suppliers.reduce((t, x) => t + x.outstanding, 0), s.total);
  assert.ok(s.committed >= 0);
});

test("monthlyFinancials: zero-filled 24 months with sales, parts revenue, service, purchases and expenses", () => {
  const today = todayISO();
  const month = today.slice(0, 7);
  const part = productId("SP-FIL-AIR");
  const machine = productId("TR-MH-575");
  const inv = addInvoice("MF-1", today, 11800_00 + 1000_00, 0, "unpaid");
  run(db, "UPDATE invoices SET taxable = ? WHERE id = ?", 11000_00, inv);
  run(db, "INSERT INTO invoice_items(invoice_id, product_id, description, qty, rate, total) VALUES(?,?,?,?,?,?)", inv, part, "Air filter", 1, 1000_00, 1180_00);
  run(db, "INSERT INTO invoice_items(invoice_id, product_id, description, qty, rate, total) VALUES(?,?,?,?,?,?)", inv, machine, "Tractor", 1, 10000_00, 11800_00);
  addInvoice("MF-2", today, 5000_00, 0, "cancelled");
  run(db, "INSERT INTO service_jobs(job_no, customer_id, complaint, status, total, completed_at) VALUES('JC-MF-1',1,'x','completed',7500_00,?)", today + "T10:00:00.000Z");
  run(db, "INSERT INTO service_jobs(job_no, customer_id, complaint, status, total) VALUES('JC-MF-2',1,'x','received',9999_00)");
  const rows = A.monthlyFinancials(db);
  assert.equal(rows.length, 24);
  assert.equal(rows.at(-1)!.month, month);
  assert.ok(rows.every((r, i) => i === 0 || r.month > rows[i - 1].month));
  const cur = rows.at(-1)!;
  assert.ok(cur.sales >= 12800_00 && cur.sales < 12800_00 + 100000_00 * 100);
  assert.ok(cur.salesExGst >= 11000_00 && cur.salesExGst < cur.sales);
  assert.ok(cur.partsRevenue >= 1180_00);
  assert.ok(cur.serviceRevenue >= 7500_00 && cur.serviceRevenue < 7500_00 + 9999_00);
  assert.ok(rows.some((r) => r.purchaseCost > 0));
  assert.ok(rows.some((r) => r.expenses > 0));
  assert.equal(A.monthlyFinancials(db, { months: 3 }).length, 3);
});

test("csv cells are quoted and spreadsheet formulas neutralised", () => {
  assert.equal(A.csvCell('a,"b"'), '"a,""b"""');
  assert.equal(A.csvCell("=1+1"), "'=1+1");
  assert.equal(A.csvCell(-5), "-5");
  assert.equal(A.toCsv([["a", 1], ["b", null]]), "a,1\r\nb,\r\n");
  assert.equal(A.rupeesPlain(123456), "1234.56");
});
