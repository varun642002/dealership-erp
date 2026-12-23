import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

// Private database, set before anything imports @/lib/db.
const dbFile = path.join(os.tmpdir(), `erp-service-${process.pid}.db`);
process.env.ERP_DB_PATH = dbFile;

// Resolve the "@/" alias, extension-less relative imports and the no-op "server-only" marker for plain node.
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
const jobs = await import("../src/lib/service/jobs.ts");
const queries = await import("../src/lib/service/queries.ts");
const stats = await import("../src/lib/service/stats.ts");
const constants = await import("../src/lib/service/constants.ts");
const dates = await import("../src/lib/dates.ts");

const { all, get, run, getDb, initDb, withTransaction } = dbMod;
const { todayISO, addDays } = dates;

const events: { action: string; detail?: unknown }[] = [];
let techId = 0;
const ctx = () => ({ userId: techId, audit: (e: { action: string; detail?: unknown }) => void events.push(e) });

let n = 0;
function makeCustomer(): number {
  n += 1;
  return run(getDb(), "INSERT INTO customers(name, phone) VALUES(?,?)", `Test Customer ${n}`, `99000${String(n).padStart(5, "0")}`).lastInsertRowid;
}

/** A sold machine unit, with an invoice to the customer and (optionally) a warranty ending on `warrantyEnd`. */
function makeSoldUnit(customerId: number, soldDate: string, warrantyEnd: string | null): number {
  const db = getDb();
  n += 1;
  const product = get<{ id: number }>(db, "SELECT id FROM products WHERE sku = 'TR-MH-575'")!;
  const unit = run(db, "INSERT INTO machine_units(product_id, chassis_no, status) VALUES(?,?,'sold')", product.id, `TESTCH${n}`).lastInsertRowid;
  const inv = run(db, "INSERT INTO invoices(no, customer_id, date, delivery_date, delivery_status) VALUES(?,?,?,?,'delivered')", `TINV-${n}`, customerId, soldDate, soldDate).lastInsertRowid;
  run(db, "INSERT INTO invoice_items(invoice_id, product_id, machine_unit_id, description, qty, rate) VALUES(?,?,?,?,1,100)", inv, product.id, unit, "Tractor");
  if (warrantyEnd) run(db, "INSERT INTO warranties(machine_unit_id, invoice_id, start, end) VALUES(?,?,?,?)", unit, inv, soldDate, warrantyEnd);
  return unit;
}

function newJob(over: Partial<Parameters<typeof jobs.createJob>[1]> = {}) {
  const customerId = over.customerId ?? makeCustomer();
  return jobs.createJob(
    getDb(),
    { customerId, machineUnitId: null, machineModel: "Swaraj 744 FE", registrationNo: "TN 30 AB 1234", complaint: "Engine noise", type: "paid", technicianId: techId, ...over },
    ctx(),
  );
}

const part = (sku: string) => get<{ id: number; stock_qty: number; base_price: number }>(getDb(), "SELECT id, stock_qty, base_price FROM products WHERE sku = ?", sku)!;
const status = (id: number) => get<{ status: string }>(getDb(), "SELECT status FROM service_jobs WHERE id = ?", id)!.status;

before(async () => {
  await initDb(); // seeds the private database, including the service seed
  techId = get<{ id: number }>(getDb(), "SELECT id FROM users WHERE email = 'service@demo.in'")!.id;
});

after(() => {
  try {
    getDb().close();
  } catch {
    /* already closed */
  }
  for (const suffix of ["", "-wal", "-shm"]) fs.rmSync(dbFile + suffix, { force: true });
});

test("seed creates ~30 job cards across every status with history and non-negative stock", () => {
  const db = getDb();
  const total = get<{ n: number }>(db, "SELECT COUNT(*) AS n FROM service_jobs WHERE job_no LIKE 'JC-%'")!.n;
  assert.ok(total >= 28 && total <= 34, `jobs seeded: ${total}`);
  const statuses = new Set(all<{ status: string }>(db, "SELECT DISTINCT status FROM service_jobs").map((r) => r.status));
  for (const s of constants.JOB_STATUSES) assert.ok(statuses.has(s), `missing status ${s}`);
  assert.equal(get<{ n: number }>(db, "SELECT COUNT(*) AS n FROM products WHERE stock_qty < 0")!.n, 0);
  assert.ok(get<{ n: number }>(db, "SELECT COUNT(*) AS n FROM audit_log WHERE action = 'service.status'")!.n > 20);
  const bad = get<{ n: number }>(
    db,
    "SELECT COUNT(*) AS n FROM service_jobs j WHERE total <> labour + COALESCE((SELECT SUM(qty*price) FROM service_parts WHERE job_id = j.id),0)",
  )!.n;
  assert.equal(bad, 0);
  const d = queries.getJobDetail(db, 1)!;
  assert.equal(d.reached.received, d.job.opened_at);
});

test("status transitions are enforced and audited", () => {
  const { id } = newJob();
  events.length = 0;
  assert.throws(() => jobs.changeStatus(getDb(), { id, to: "completed" }, ctx()), /cannot move/);
  assert.throws(() => jobs.changeStatus(getDb(), { id, to: "delivered" }, ctx()), /cannot move/);
  jobs.changeStatus(getDb(), { id, to: "inspection" }, ctx());
  jobs.changeStatus(getDb(), { id, to: "in_progress" }, ctx());
  jobs.changeStatus(getDb(), { id, to: "waiting_parts" }, ctx());
  assert.throws(() => jobs.changeStatus(getDb(), { id, to: "completed" }, ctx()), /cannot move/);
  jobs.changeStatus(getDb(), { id, to: "in_progress" }, ctx());
  jobs.changeStatus(getDb(), { id, to: "completed" }, ctx());
  assert.ok(get<{ completed_at: string | null }>(getDb(), "SELECT completed_at FROM service_jobs WHERE id = ?", id)!.completed_at);
  assert.throws(() => jobs.changeStatus(getDb(), { id, to: "in_progress" }, ctx()), /cannot move/);
  jobs.changeStatus(getDb(), { id, to: "delivered" }, ctx());
  assert.equal(status(id), "delivered");
  assert.throws(() => jobs.changeStatus(getDb(), { id, to: "received" }, ctx()), /cannot move/);
  assert.equal(events.filter((e) => e.action === "service.status").length, 6);
  assert.ok(constants.canTransition("waiting_parts", "in_progress"));
  assert.ok(!constants.canTransition("completed", "inspection"));
});

test("parts deduct stock, removal restores it, insufficient stock fails cleanly", () => {
  const { id } = newJob();
  const oil = part("SP-FIL-OIL");
  const r = jobs.addPart(getDb(), { jobId: id, productId: oil.id, qty: 2 }, ctx());
  assert.equal(part("SP-FIL-OIL").stock_qty, oil.stock_qty - 2);
  assert.equal(r.total, 2 * oil.base_price);
  const mv = get<{ qty_delta: number; type: string; ref_type: string }>(getDb(), "SELECT qty_delta, type, ref_type FROM stock_movements WHERE ref_id = ? ORDER BY id DESC LIMIT 1", id)!;
  assert.deepEqual({ ...mv }, { qty_delta: -2, type: "service_use", ref_type: "service_job" });

  jobs.setLabour(getDb(), { id, labour: 150000 }, ctx());
  assert.equal(get<{ total: number }>(getDb(), "SELECT total FROM service_jobs WHERE id = ?", id)!.total, 150000 + 2 * oil.base_price);

  jobs.removePart(getDb(), { jobId: id, partId: r.partId }, ctx());
  assert.equal(part("SP-FIL-OIL").stock_qty, oil.stock_qty);
  assert.equal(get<{ total: number }>(getDb(), "SELECT total FROM service_jobs WHERE id = ?", id)!.total, 150000);

  const pump = part("SP-HYD-PMP");
  assert.throws(
    () => withTransaction(getDb(), () => jobs.addPart(getDb(), { jobId: id, productId: pump.id, qty: pump.stock_qty + 1 }, ctx())),
    /Insufficient stock/,
  );
  assert.equal(part("SP-HYD-PMP").stock_qty, pump.stock_qty);
  assert.equal(get<{ n: number }>(getDb(), "SELECT COUNT(*) AS n FROM service_parts WHERE job_id = ?", id)!.n, 0);

  const tractor = get<{ id: number }>(getDb(), "SELECT id FROM products WHERE sku = 'TR-MH-575'")!;
  assert.throws(() => jobs.addPart(getDb(), { jobId: id, productId: tractor.id, qty: 1 }, ctx()), /spare part/);
});

test("parts and labour are locked once the job is completed", () => {
  const { id } = newJob();
  const filter = part("SP-FIL-AIR");
  const added = jobs.addPart(getDb(), { jobId: id, productId: filter.id, qty: 1 }, ctx());
  for (const to of ["inspection", "in_progress", "completed"] as const) jobs.changeStatus(getDb(), { id, to }, ctx());
  assert.throws(() => jobs.addPart(getDb(), { jobId: id, productId: filter.id, qty: 1 }, ctx()), /cannot be changed/);
  assert.throws(() => jobs.removePart(getDb(), { jobId: id, partId: added.partId }, ctx()), /cannot be changed/);
  assert.throws(() => jobs.setLabour(getDb(), { id, labour: 100 }, ctx()), /cannot be changed/);
  assert.throws(() => jobs.setInspection(getDb(), { id, details: "x" }, ctx()), /cannot be changed/);
});

test("warranty jobs check the warranties table and charge nothing", () => {
  const customerId = makeCustomer();
  const covered = makeSoldUnit(customerId, addDays(todayISO(), -100), addDays(todayISO(), 200));
  const expired = makeSoldUnit(customerId, addDays(todayISO(), -900), addDays(todayISO(), -10));
  const none = makeSoldUnit(customerId, addDays(todayISO(), -50), null);

  assert.ok(jobs.findActiveWarranty(getDb(), covered));
  assert.equal(jobs.findActiveWarranty(getDb(), expired), undefined);

  assert.throws(() => newJob({ customerId, machineUnitId: expired, machineModel: null, type: "warranty" }), /No active warranty/);
  assert.throws(() => newJob({ customerId, machineUnitId: none, machineModel: null, type: "warranty" }), /No active warranty/);
  assert.throws(() => newJob({ customerId, machineModel: "Free text", type: "warranty" }), /No active warranty/);

  const { id } = newJob({ customerId, machineUnitId: covered, machineModel: null, type: "warranty" });
  assert.throws(() => newJob({ customerId, machineUnitId: covered, machineModel: null }), /already has an open job/);
  const p = part("SP-FIL-OIL");
  const r = jobs.addPart(getDb(), { jobId: id, productId: p.id, qty: 1 }, ctx());
  assert.equal(r.total, 0);
  assert.equal(get<{ price: number }>(getDb(), "SELECT price FROM service_parts WHERE id = ?", r.partId)!.price, 0);
  assert.throws(() => jobs.setLabour(getDb(), { id, labour: 500 }, ctx()), /not chargeable/);
  assert.equal(get<{ total: number }>(getDb(), "SELECT total FROM service_jobs WHERE id = ?", id)!.total, 0);
  assert.equal(queries.getJobDetail(getDb(), id)!.warranty?.machine_unit_id, covered);
});

test("a machine must belong to the customer and technician must be service staff", () => {
  const owner = makeCustomer();
  const other = makeCustomer();
  const unit = makeSoldUnit(owner, addDays(todayISO(), -30), null);
  assert.throws(() => newJob({ customerId: other, machineUnitId: unit, machineModel: null }), /not recorded as sold/);
  const sales = get<{ id: number }>(getDb(), "SELECT id FROM users WHERE role = 'sales'")!.id;
  assert.throws(() => newJob({ customerId: owner, technicianId: sales }), /technician/);
  assert.throws(() => newJob({ customerId: owner, machineModel: "  " }), /Select a machine/);
  const { jobNo } = newJob({ customerId: owner, machineUnitId: unit, machineModel: null });
  assert.match(jobNo, /^JC-\d{4}-\d{4}$/);
});

test("dashboard helpers", () => {
  const db = getDb();
  const open = get<{ n: number }>(db, "SELECT COUNT(*) AS n FROM service_jobs WHERE status NOT IN ('completed','delivered')")!.n;
  assert.equal(stats.getOpenJobsCount(db), open);

  const load = stats.getTechnicianWorkload(db);
  const me = load.find((w) => w.technicianId === techId)!;
  assert.ok(me && me.open === open && me.completed > 0 && typeof me.name === "string");

  const rev = stats.getServiceRevenueByMonth(db);
  assert.equal(rev.length, 12);
  assert.ok(rev.every((m) => /^\d{4}-\d{2}$/.test(m.month) && m.total === m.labour + m.parts));
  const sum = rev.reduce((s, m) => s + m.total, 0);
  assert.ok(sum > 0);

  const from = addDays(todayISO(), -400);
  const used = stats.getPartsConsumption(db, { from, to: todayISO() });
  assert.ok(used.length > 0);
  assert.ok(used.every((u) => u.qty > 0 && u.value > 0));
  const qtyInParts = get<{ q: number }>(db, "SELECT SUM(qty) AS q FROM service_parts")!.q;
  assert.equal(used.reduce((s, u) => s + u.qty, 0), qtyInParts);
  assert.deepEqual(stats.getPartsConsumption(db, { from: addDays(todayISO(), 5) }), []);
});

test("warranty register states and service-due list", () => {
  const db = getDb();
  const today = todayISO();
  const customerId = makeCustomer();
  const active = makeSoldUnit(customerId, addDays(today, -60), addDays(today, 300));
  const expiring = makeSoldUnit(customerId, addDays(today, -700), addDays(today, 10));
  const expired = makeSoldUnit(customerId, addDays(today, -800), addDays(today, -5));
  const state = (unit: number) => queries.listWarranties(db, {}).find((w) => w.machine_unit_id === unit)?.state;
  assert.equal(state(active), "active");
  assert.equal(state(expiring), "expiring");
  assert.equal(state(expired), "expired");
  assert.ok(queries.listWarranties(db, { state: "expiring" }).some((w) => w.machine_unit_id === expiring));
  assert.ok(!queries.listWarranties(db, { state: "active" }).some((w) => w.machine_unit_id === expiring));
  assert.equal(queries.warrantyCounts(db).all, all(db, "SELECT id FROM warranties").length);

  const due = queries.listServiceDue(db, { scope: "overdue" });
  assert.ok(due.some((r) => r.machine_unit_id === expiring && r.last_kind === "delivery" && r.customer_phone));
  assert.ok(!due.some((r) => r.machine_unit_id === active));
  assert.ok(queries.listServiceDue(db, { scope: "all" }).some((r) => r.machine_unit_id === active));

  // An open job card removes the machine from the due list; a recent completed service resets the clock.
  const { id } = newJob({ customerId, machineUnitId: expiring, machineModel: null });
  assert.ok(!queries.listServiceDue(db, { scope: "overdue" }).some((r) => r.machine_unit_id === expiring));
  for (const to of ["inspection", "in_progress", "completed"] as const) jobs.changeStatus(db, { id, to }, ctx());
  assert.ok(!queries.listServiceDue(db, { scope: "overdue" }).some((r) => r.machine_unit_id === expiring));
  const row = queries.listServiceDue(db, { scope: "all" }).find((r) => r.machine_unit_id === expiring)!;
  assert.equal(row.last_kind, "service");
});

test("job list filters and status counts", () => {
  const db = getDb();
  const all1 = queries.listJobs(db, {});
  const counts = queries.jobStatusCounts(db, {});
  assert.equal(counts.all, all1.length > 0 ? get<{ n: number }>(db, "SELECT COUNT(*) AS n FROM service_jobs")!.n : 0);
  const received = queries.listJobs(db, { status: "received" });
  assert.equal(received.length, counts.received);
  const byTech = queries.listJobs(db, { technicianId: techId });
  assert.ok(byTech.every((j) => j.technician_id === techId));
  const first = all1[0];
  assert.ok(queries.listJobs(db, { q: first.job_no }).some((j) => j.id === first.id));
  assert.equal(queries.listJobs(db, { from: addDays(todayISO(), 3) }).length, 0);
});
