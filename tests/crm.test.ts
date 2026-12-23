import test, { before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  addFollowup,
  appendEnquiryNote,
  countCustomers,
  countEnquiriesByStatus,
  createCustomer,
  createEnquiry,
  csvCell,
  findCustomersByPhone,
  getCustomerById,
  getCustomerOptions,
  getCustomerPurchases,
  getCustomerSummary,
  listCustomers,
  listEnquiries,
  listOpenFollowups,
  markEnquiryStatus,
  setFollowupDone,
  updateCustomer,
  type CustomerInput,
} from "../src/lib/crm/index.ts";
import { seed as seedCrm } from "../src/lib/db/seed/crm.ts";

process.env.ERP_DB_PATH = path.join(os.tmpdir(), `erp-crm-${process.pid}.db`);
const dbFile = process.env.ERP_DB_PATH;
for (const suffix of ["", "-wal", "-shm"]) fs.rmSync(dbFile + suffix, { force: true });

const db = new DatabaseSync(dbFile);
db.exec("PRAGMA foreign_keys = ON");
db.exec(fs.readFileSync(path.join(import.meta.dirname, "..", "src", "lib", "db", "schema.sql"), "utf8"));

const input = (over: Partial<CustomerInput> = {}): CustomerInput => ({
  name: "Test Farmer", phone: "9000000001", village: "Attur", district: "Salem", state: "Tamil Nadu", gstin: null,
  land_acres: 5, crops: "Paddy", email: null, farmer_type: "small_farmer", preferred_machinery: null, ...over,
});

const today = (offset = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

let salesId = 0;

before(async () => {
  db.prepare("INSERT INTO users(name,email,password_hash,role) VALUES('Karthik','sales@demo.in','x','sales')").run();
  salesId = Number((db.prepare("SELECT id FROM users WHERE email='sales@demo.in'").get() as { id: number }).id);
  db.prepare("INSERT INTO categories(name,kind) VALUES('Tractors','machine')").run();
  for (const sku of ["PT-VST-130", "TR-MH-575", "IM-ROT-6", "TR-SW-744", "HV-RP-1800", "TR-JD-5050", "IM-CUL-9", "TR-SN-745", "IM-SDR-9", "IM-SPR-400", "IM-TRL-2T", "TR-KB-MU4501", "IM-MBP-2", "SP-HYD-PMP"]) {
    db.prepare("INSERT INTO products(sku,name,category_id) VALUES(?,?,1)").run(sku, `Product ${sku}`);
  }
  for (let i = 1; i <= 15; i++) {
    db.prepare("INSERT INTO customers(name,phone,village,district,state,farmer_type) VALUES(?,?,?,?,?,?)").run(
      `Seed Customer ${i}`, `98940100${String(i).padStart(2, "0")}`, i % 2 ? "Attur" : "Perundurai", i % 2 ? "Salem" : "Erode", "Tamil Nadu",
      i % 3 === 0 ? "large_farmer" : "small_farmer",
    );
  }
  await seedCrm(db as never);
});

test("seed creates enquiries across all statuses and follow-ups, all assigned to the sales user", () => {
  const rows = listEnquiries(db as never, {}, 500, 0);
  assert.equal(rows.length, 25);
  const counts = countEnquiriesByStatus(db as never);
  for (const s of ["new", "contacted", "quoted", "won", "lost"] as const) assert.ok(counts[s] > 0, s);
  assert.ok(rows.every((r) => r.assigned_to === salesId));
  assert.equal((db.prepare("SELECT COUNT(*) AS n FROM followups").get() as { n: number }).n, 20);
  const b = listOpenFollowups(db as never, today());
  assert.ok(b.overdue.length > 0 && b.today.length > 0 && b.upcoming.length > 0);
  assert.ok(b.overdue.every((f) => f.due_date < today()));
});

test("seed is a no-op when enquiries already exist", async () => {
  await seedCrm(db as never);
  assert.equal(listEnquiries(db as never, {}, 500, 0).length, 25);
});

test("customer options and lookup", () => {
  const opts = getCustomerOptions(db as never);
  assert.equal(opts.length, 15);
  assert.ok(opts[0].label.includes(opts[0].phone));
  assert.equal(getCustomerById(db as never, opts[0].id)?.name, opts[0].name);
  assert.equal(getCustomerById(db as never, 99999), undefined);
});

test("duplicate phone is blocked unless explicitly allowed (spaces and hyphens ignored)", () => {
  const id = createCustomer(db as never, input());
  assert.equal(getCustomerById(db as never, id)?.phone, "9000000001");
  assert.throws(() => createCustomer(db as never, input({ name: "Other", phone: "90000-00001" })), /already uses/);
  assert.throws(() => createCustomer(db as never, input({ name: "Other", phone: "9000 000 001" })), /already uses/);
  const id2 = createCustomer(db as never, input({ name: "Family", phone: "9000000001" }), { allowDuplicate: true });
  assert.notEqual(id, id2);
  assert.equal(findCustomersByPhone(db as never, "9000000001").length, 2);
  assert.equal(findCustomersByPhone(db as never, "9000000001", id).length, 1);
});

test("updateCustomer allows keeping own phone but not taking another's", () => {
  const a = createCustomer(db as never, input({ name: "Upd A", phone: "9111111111" }));
  createCustomer(db as never, input({ name: "Upd B", phone: "9222222222" }));
  updateCustomer(db as never, a, input({ name: "Upd A2", phone: "9111111111", land_acres: 9 }));
  assert.equal(getCustomerById(db as never, a)?.name, "Upd A2");
  assert.equal(getCustomerById(db as never, a)?.land_acres, 9);
  assert.throws(() => updateCustomer(db as never, a, input({ phone: "9222222222" })), /already uses/);
  assert.throws(() => updateCustomer(db as never, 99999, input()), /not found/);
});

test("customer list filters: name, phone, village, type, district; LIKE wildcards are escaped", () => {
  assert.equal(countCustomers(db as never, { q: "seed customer 1" }), 7);
  assert.equal(listCustomers(db as never, { q: "98940 10005" })[0]?.name, "Seed Customer 5");
  assert.ok(listCustomers(db as never, { q: "perundurai" }).every((c) => c.village === "Perundurai"));
  assert.ok(listCustomers(db as never, { farmerType: "large_farmer", district: "Salem" }).every((c) => c.farmer_type === "large_farmer" && c.district === "Salem"));
  assert.equal(countCustomers(db as never, { q: "%" }), 0);
  assert.equal(countCustomers(db as never, { q: "_" }), 0);
  assert.equal(listCustomers(db as never, {}, 5, 0).length, 5);
});

test("outstanding = sum(total - paid) on non-cancelled invoices", () => {
  const cust = createCustomer(db as never, input({ name: "Billing Customer", phone: "9333333333" }));
  const ins = db.prepare("INSERT INTO invoices(no,customer_id,date,total,paid,status) VALUES(?,?,?,?,?,?)");
  const i1 = Number(ins.run("T-1", cust, today(-10), 100000, 40000, "partial").lastInsertRowid);
  ins.run("T-2", cust, today(-5), 50000, 0, "unpaid");
  ins.run("T-3", cust, today(-3), 999999, 0, "cancelled");
  ins.run("T-4", cust, today(-1), 20000, 20000, "paid");
  db.prepare("INSERT INTO invoice_items(invoice_id,description,qty,rate,total) VALUES(?,?,?,?,?)").run(i1, "Rotavator", 1, 100000, 100000);

  const s = getCustomerSummary(db as never, cust);
  assert.equal(s.outstanding, 60000 + 50000);
  assert.equal(s.invoiceCount, 3);
  assert.equal(listCustomers(db as never, { q: "Billing Customer" })[0].outstanding, 110000);

  const purchases = getCustomerPurchases(db as never, cust);
  assert.equal(purchases.length, 4);
  assert.equal(purchases.find((p) => p.no === "T-1")?.items.length, 1);
  assert.equal(getCustomerSummary(db as never, 99999).outstanding, 0);
});

test("markEnquiryStatus changes status, audits, and honours onlyForward", () => {
  const cust = Number((db.prepare("SELECT id FROM customers WHERE phone='9894010001'").get() as { id: number }).id);
  const id = createEnquiry(db as never, { customer_id: cust, product_id: null, source: "walk-in", budget: null, assigned_to: salesId, notes: null });
  assert.deepEqual(markEnquiryStatus(db as never, id, "contacted", salesId), { changed: true, previous: "new" });
  assert.deepEqual(markEnquiryStatus(db as never, id, "contacted", salesId), { changed: false, previous: "contacted" });
  markEnquiryStatus(db as never, id, "won", salesId);
  assert.equal(markEnquiryStatus(db as never, id, "quoted", salesId, { onlyForward: true }).changed, false);
  assert.equal((db.prepare("SELECT status FROM enquiries WHERE id=?").get(id) as { status: string }).status, "won");
  assert.equal(markEnquiryStatus(db as never, id, "quoted", salesId).changed, true);
  const audits = db.prepare("SELECT user_name, detail FROM audit_log WHERE entity='enquiry' AND entity_id=? AND action='enquiry.status'").all(String(id));
  assert.equal(audits.length, 3);
  assert.equal(audits[0].user_name, "Karthik");
  assert.throws(() => markEnquiryStatus(db as never, id, "bogus" as never, salesId), /Unknown/);
  assert.throws(() => markEnquiryStatus(db as never, 99999, "won", salesId), /not found/);
  markEnquiryStatus(db as never, id, "new", salesId, { audit: false });
  assert.equal(db.prepare("SELECT 1 FROM audit_log WHERE entity_id=? AND detail LIKE '%\"to\":\"new\"%'").all(String(id)).length, 0);
});

test("createEnquiry validates references; notes append with a signature", () => {
  assert.throws(() => createEnquiry(db as never, { customer_id: 99999, product_id: null, source: null, budget: null, assigned_to: null, notes: null }), /Customer not found/);
  const cust = Number((db.prepare("SELECT id FROM customers WHERE phone='9894010002'").get() as { id: number }).id);
  assert.throws(() => createEnquiry(db as never, { customer_id: cust, product_id: 99999, source: null, budget: null, assigned_to: null, notes: null }), /product not found/);
  assert.throws(() => createEnquiry(db as never, { customer_id: cust, product_id: null, source: null, budget: null, assigned_to: 99999, notes: null }), /staff member/);
  const id = createEnquiry(db as never, { customer_id: cust, product_id: null, source: "phone", budget: 5000000, assigned_to: salesId, notes: "first" });
  appendEnquiryNote(db as never, id, "  second  ", "Karthik", new Date("2026-12-22T10:30:00Z"));
  const notes = (db.prepare("SELECT notes FROM enquiries WHERE id=?").get(id) as { notes: string }).notes;
  assert.equal(notes, "first\n\n[2026-12-22 10:30 | Karthik] second");
});

test("follow-ups: add, bucket, mark done and reopen", () => {
  const cust = Number((db.prepare("SELECT id FROM customers WHERE phone='9894010003'").get() as { id: number }).id);
  const eid = createEnquiry(db as never, { customer_id: cust, product_id: null, source: null, budget: null, assigned_to: salesId, notes: null });
  const f1 = addFollowup(db as never, eid, today(-2), "overdue one", salesId);
  const f2 = addFollowup(db as never, eid, today(0), "today one", salesId);
  const f3 = addFollowup(db as never, eid, today(3), "later one", salesId);
  const has = (rows: { id: number }[], id: number) => rows.some((r) => r.id === id);
  let b = listOpenFollowups(db as never, today());
  assert.ok(has(b.overdue, f1) && has(b.today, f2) && has(b.upcoming, f3));
  assert.equal(setFollowupDone(db as never, f1, true), eid);
  b = listOpenFollowups(db as never, today());
  assert.ok(!has(b.overdue, f1));
  setFollowupDone(db as never, f1, false);
  assert.ok(has(listOpenFollowups(db as never, today()).overdue, f1));
  // follow-ups on closed enquiries are not listed
  markEnquiryStatus(db as never, eid, "lost", salesId);
  b = listOpenFollowups(db as never, today());
  assert.ok(!has(b.overdue, f1) && !has(b.today, f2) && !has(b.upcoming, f3));
  assert.throws(() => addFollowup(db as never, 99999, today(), null, salesId), /not found/);
  assert.throws(() => setFollowupDone(db as never, 99999, true), /not found/);
});

test("enquiry filters and status counts", () => {
  assert.ok(listEnquiries(db as never, { status: "won" }).every((e) => e.status === "won"));
  assert.ok(listEnquiries(db as never, { q: "98940 10006" }).every((e) => e.customer_phone === "9894010006"));
  assert.ok(listEnquiries(db as never, { assignedTo: salesId, source: "walk-in" }).every((e) => e.source === "walk-in"));
  assert.equal(listEnquiries(db as never, { q: "%" }).length, 0);
  const all = listEnquiries(db as never, {}, 1000).length;
  const counts = countEnquiriesByStatus(db as never);
  assert.equal(counts.new + counts.contacted + counts.quoted + counts.won + counts.lost, all);
});

test("csvCell escapes quotes/commas and neutralises formula injection", () => {
  assert.equal(csvCell('a,"b"'), '"a,""b"""');
  assert.equal(csvCell("=HYPERLINK(\"x\")"), '"\'=HYPERLINK(""x"")"');
  assert.equal(csvCell("@cmd"), "'@cmd");
  assert.equal(csvCell(null), "");
  assert.equal(csvCell(12.5), "12.5");
});
