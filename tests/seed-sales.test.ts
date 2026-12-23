import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { pathToFileURL } from "node:url";
import { register } from "node:module";

const tmpBase = path.join(os.tmpdir(), `erp-seed-sales-${process.pid}-${Date.now()}`);
process.env.ERP_DB_PATH = `${tmpBase}-env.db`;

// Resolve "@/..." aliases, extensionless relative imports and the "server-only" marker for plain node.
const srcUrl = pathToFileURL(path.join(process.cwd(), "src")).href + "/";
const hooks = `
import { existsSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
const SRC = ${JSON.stringify(srcUrl)};
const isFile = (u) => { try { return u.startsWith("file:") && statSync(fileURLToPath(u)).isFile(); } catch { return false; } };
export async function resolve(spec, ctx, next) {
  if (spec === "server-only") return { url: "data:text/javascript,", shortCircuit: true };
  let base;
  if (spec.startsWith("@/")) base = SRC + spec.slice(2);
  else if ((spec.startsWith("./") || spec.startsWith("../")) && ctx.parentURL && ctx.parentURL.startsWith("file:")) base = new URL(spec, ctx.parentURL).href;
  else return next(spec, ctx);
  for (const cand of [base, base + ".ts", base + "/index.ts"]) if (isFile(cand)) return next(cand, ctx);
  return next(spec, ctx);
}
`;
register("data:text/javascript," + encodeURIComponent(hooks), import.meta.url);

const { DatabaseSync } = await import("node:sqlite");
type DB = InstanceType<typeof DatabaseSync>;
const dbMod = await import("@/lib/db");
const core = await import("@/lib/db/seed/core");
const master = await import("@/lib/db/seed/master");
const sales = await import("@/lib/db/seed/sales");

const files: string[] = [];
async function build(tag: string): Promise<DB> {
  const file = `${tmpBase}-${tag}.db`;
  files.push(file);
  const db = new DatabaseSync(file);
  db.exec("PRAGMA foreign_keys = ON");
  dbMod.migrate(db);
  db.exec("BEGIN IMMEDIATE");
  await core.seed(db);
  await master.seed(db);
  await sales.seed(db);
  db.exec("COMMIT");
  return db;
}
const q = <T>(db: DB, sql: string, ...p: (string | number)[]) => db.prepare(sql).all(...p).map((r) => ({ ...r })) as T[];
const one = <T>(db: DB, sql: string, ...p: (string | number)[]) => q<T>(db, sql, ...p)[0];

const a = await build("a");
const b = await build("b");

after(() => {
  a.close();
  b.close();
  for (const f of files) for (const s of ["", "-wal", "-shm"]) fs.rmSync(f + s, { force: true });
});

test("history bounds are exported", () => {
  assert.equal(sales.HISTORY_START, "2024-01");
  assert.equal(sales.HISTORY_END, "2026-12");
});

test("volume is realistic and covers every month 2024-01..2026-11", () => {
  const n = one<{ n: number }>(a, "SELECT COUNT(*) AS n FROM invoices").n;
  assert.ok(n >= 900 && n <= 1600, `invoice count ${n}`);
  const months = new Set(q<{ ym: string }>(a, "SELECT DISTINCT substr(date,1,7) AS ym FROM invoices").map((r) => r.ym));
  for (let i = 0; i < 35; i++) {
    const ym = `${2024 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
    assert.ok(months.has(ym), `missing ${ym}`);
  }
  assert.ok(months.has("2026-12"), "December 2026 partial month present");
  assert.ok(![...months].some((m) => m < "2024-01" || m > "2026-12"));
  assert.ok(one<{ d: string }>(a, "SELECT MAX(date) AS d FROM invoices").d <= "2026-12-22");
});

test("tractor sales peak Jun-Sep versus Dec-Mar", () => {
  const rows = q<{ ym: string; units: number }>(
    a,
    `SELECT substr(i.date,1,7) AS ym, SUM(ii.qty) AS units FROM invoice_items ii
     JOIN invoices i ON i.id = ii.invoice_id JOIN products p ON p.id = ii.product_id JOIN categories c ON c.id = p.category_id
     WHERE c.name = 'Tractors' AND i.date < '2026-12-01' GROUP BY ym`,
  );
  const avg = (months: string[]) => {
    const sel = rows.filter((r) => months.includes(r.ym.slice(5)));
    return sel.reduce((s, r) => s + r.units, 0) / 3 / months.length;
  };
  const peak = avg(["06", "07", "08", "09"]);
  const low = avg(["12", "01", "02", "03"]);
  assert.ok(peak > low * 1.5, `peak ${peak} vs low ${low}`);
});

test("invoice totals are consistent with items, tax and payments", () => {
  const bad = q(
    a,
    `SELECT i.no FROM invoices i
     LEFT JOIN (SELECT invoice_id, SUM(total) t, SUM(taxable) tx, SUM(cgst) c, SUM(sgst) s, SUM(igst) g FROM invoice_items GROUP BY invoice_id) x ON x.invoice_id = i.id
     LEFT JOIN (SELECT invoice_id, SUM(amount) p FROM payments GROUP BY invoice_id) y ON y.invoice_id = i.id
     WHERE x.t IS NULL OR i.total <> x.t OR i.taxable <> x.tx OR i.cgst <> x.c OR i.sgst <> x.s OR i.igst <> x.g
        OR i.total <> i.taxable + i.cgst + i.sgst + i.igst OR i.paid <> COALESCE(y.p, 0) OR i.paid > i.total
        OR (i.is_igst = 1 AND (i.cgst <> 0 OR i.sgst <> 0)) OR (i.is_igst = 0 AND i.igst <> 0)
        OR i.status <> CASE WHEN i.paid >= i.total THEN 'paid' WHEN i.paid > 0 THEN 'partial' ELSE 'unpaid' END`,
  );
  assert.deepEqual(bad, []);
  const badItems = q(a, "SELECT id FROM invoice_items WHERE total <> taxable + cgst + sgst + igst");
  assert.deepEqual(badItems, []);
  assert.equal(one<{ n: number }>(a, "SELECT COUNT(*) AS n FROM invoices i JOIN customers c ON c.id = i.customer_id WHERE i.district IS NOT c.district").n, 0);
});

test("invoice numbers are unique, well formed and sequences continue", () => {
  const rows = q<{ no: string }>(a, "SELECT no FROM invoices");
  assert.equal(new Set(rows.map((r) => r.no)).size, rows.length);
  assert.ok(rows.every((r) => /^INV-20(24|25|26)-\d{4}$/.test(r.no)));
  for (const year of [2024, 2025, 2026]) {
    const max = one<{ m: number }>(a, "SELECT MAX(CAST(substr(no,10) AS INTEGER)) AS m FROM invoices WHERE no LIKE ?", `INV-${year}-%`).m;
    const cnt = one<{ n: number }>(a, "SELECT COUNT(*) AS n FROM invoices WHERE no LIKE ?", `INV-${year}-%`).n;
    assert.equal(max, cnt);
    assert.equal(one<{ next_no: number }>(a, "SELECT next_no FROM sequences WHERE name = ?", `INV-${year}`).next_no, max + 1);
  }
  const first = one<{ no: string }>(a, "SELECT no FROM invoices ORDER BY date, id LIMIT 1").no;
  assert.equal(first, "INV-2024-0001");
});

test("sale mix, finance, subsidy and receivables look realistic", () => {
  const types = Object.fromEntries(q<{ sale_type: string; n: number }>(a, "SELECT sale_type, COUNT(*) AS n FROM invoices GROUP BY sale_type").map((r) => [r.sale_type, r.n]));
  const total = Object.values(types).reduce((s, n) => s + n, 0);
  assert.ok(types.cash / total > 0.3 && types.credit / total > 0.15 && types.finance / total > 0.2, JSON.stringify(types));
  assert.deepEqual(
    q(a, "SELECT id FROM invoices WHERE (sale_type = 'finance') <> (finance_provider IS NOT NULL) OR (sale_type = 'finance' AND (loan_amount < total * 0.5 OR loan_amount > total * 0.8))"),
    [],
  );
  assert.ok(one<{ n: number }>(a, "SELECT COUNT(*) AS n FROM invoices WHERE subsidy_amount > 0 AND subsidy_scheme IS NOT NULL").n > 10);
  assert.equal(one<{ n: number }>(a, "SELECT COUNT(*) AS n FROM invoices WHERE date < '2026-04-01' AND status <> 'paid'").n, 0);
  assert.ok(one<{ n: number }>(a, "SELECT COUNT(*) AS n FROM invoices WHERE status <> 'paid' AND date BETWEEN '2026-09-23' AND '2026-11-22'").n > 0, "aged receivables");
  assert.ok(one<{ n: number }>(a, "SELECT COUNT(*) AS n FROM invoices WHERE delivery_status <> 'delivered' AND date >= '2026-12-01'").n > 0);
  assert.equal(one<{ n: number }>(a, "SELECT COUNT(*) AS n FROM invoices WHERE created_by IS NULL OR created_by <> (SELECT id FROM users WHERE email = 'sales@demo.in')").n, 0);
  assert.equal(one<{ n: number }>(a, "SELECT COUNT(*) AS n FROM invoices WHERE is_igst = 1").n > 0, true, "IGST for out-of-state customers");
});

test("serialized machines get sold units and warranties; stock is untouched", () => {
  const items = one<{ n: number }>(a, "SELECT COUNT(*) AS n FROM invoice_items ii JOIN products p ON p.id = ii.product_id WHERE p.serialized = 1").n;
  assert.ok(items > 100);
  assert.equal(one<{ n: number }>(a, "SELECT COUNT(*) AS n FROM invoice_items ii JOIN products p ON p.id = ii.product_id WHERE p.serialized = 1 AND (ii.machine_unit_id IS NULL OR ii.qty <> 1)").n, 0);
  assert.equal(one<{ n: number }>(a, "SELECT COUNT(*) AS n FROM machine_units WHERE status = 'sold'").n, items);
  assert.equal(one<{ n: number }>(a, "SELECT COUNT(*) AS n FROM machine_units WHERE status = 'in_stock'").n, 10);
  const delivered = one<{ n: number }>(
    a,
    "SELECT COUNT(*) AS n FROM invoice_items ii JOIN invoices i ON i.id = ii.invoice_id WHERE ii.machine_unit_id IS NOT NULL AND i.delivery_status = 'delivered'",
  ).n;
  assert.equal(one<{ n: number }>(a, "SELECT COUNT(*) AS n FROM warranties").n, delivered);
  assert.equal(
    one<{ n: number }>(a, "SELECT COUNT(*) AS n FROM warranties w JOIN invoices i ON i.id = w.invoice_id WHERE w.start <> i.delivery_date OR w.end <= w.start").n,
    0,
  );
  assert.equal(one<{ n: number }>(a, "SELECT COUNT(*) AS n FROM stock_movements WHERE type = 'sale'").n, 0);
  assert.equal(one<{ n: number }>(a, "SELECT COUNT(*) AS n FROM stock_movements").n, 0 + one<{ n: number }>(a, "SELECT COUNT(*) AS n FROM stock_movements WHERE ref_type = 'seed'").n);
});

test("seed is deterministic across two fresh databases", () => {
  const fingerprint = (db: DB) => {
    const h = crypto.createHash("sha256");
    for (const t of ["invoices", "invoice_items", "payments", "machine_units", "warranties", "sequences"]) {
      h.update(JSON.stringify(q(db, `SELECT * FROM ${t} ORDER BY 1, 2`)));
    }
    return h.digest("hex");
  };
  assert.equal(fingerprint(a), fingerprint(b));
});
