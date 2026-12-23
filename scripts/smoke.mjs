#!/usr/bin/env node
/**
 * HTTP smoke test: signs in as each of the 6 roles and requests every page and CSV export under src/app/(app).
 *
 * Usage (from the erp/ folder, with the app already running, e.g. `npm run dev -- -p 3100`):
 *   node scripts/smoke.mjs [baseUrl]            # default http://localhost:3100
 *   node scripts/smoke.mjs http://localhost:3100 --verbose   # also print every OK row
 *
 * Needs Node 24+ (reads the SQLite file with node:sqlite and imports src/lib/permissions.ts directly).
 * Sessions are signed the same way src/lib/auth.ts does it, so the script must see the same signing key as the server:
 *   - server without AUTH_SECRET: nothing to set, run the script from the same erp/ directory (it reads data/.auth-key,
 *     which the server creates on first use);
 *   - otherwise export the same AUTH_SECRET (>= 16 chars) for the server and for this script.
 * The signed cookie also carries users.session_version (read from the database).
 * ERP_DB_PATH (optional) points at the database to read sample ids and user ids from (default data/erp.db).
 *
 * Expectation per URL: the permission the page/route guards itself with (requirePerm("...") in its source) decides
 * 200 vs 403. Sidebar links are also checked against NAV, so a menu entry that leads to 403 is reported as a mismatch.
 * Exit code 1 on any 5xx, streamed-error marker, wrong 200/403, redirect-to-login while signed in, or NAV/page mismatch.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";

const args = process.argv.slice(2);
const BASE = (args.find((a) => a.startsWith("http")) ?? "http://localhost:3100").replace(/\/$/, "");
const VERBOSE = args.includes("--verbose");
const ROOT = process.cwd();
const APP_DIR = path.join(ROOT, "src", "app", "(app)");

const { NAV, ROLES, can } = await import(pathToFileURL(path.join(ROOT, "src", "lib", "permissions.ts")).href);

function signingKey() {
  const env = process.env.AUTH_SECRET;
  if (env && env.length >= 16) return env;
  try {
    return fs.readFileSync(path.join(ROOT, "data", ".auth-key"), "utf8").trim();
  } catch {
    throw new Error("No AUTH_SECRET set and data/.auth-key not found. Start the server once (or export the server's AUTH_SECRET).");
  }
}
function sessionToken(userId) {
  const version = db.prepare("SELECT session_version AS v FROM users WHERE id = ?").get(userId)?.v ?? 0;
  const payload = `${userId}.${version}.${Date.now() + 3600_000}`;
  return `${payload}.${crypto.createHmac("sha256", signingKey()).update(payload).digest("base64url")}`;
}

const dbFile = process.env.ERP_DB_PATH ?? path.join(ROOT, "data", "erp.db");
const db = new DatabaseSync(dbFile, { readOnly: true });
const one = (sql) => db.prepare(sql).get();
const userId = Object.fromEntries(ROLES.map((r) => [r, one(`SELECT id FROM users WHERE role = '${r}' AND active = 1 ORDER BY id LIMIT 1`)?.id]));
const missing = ROLES.filter((r) => !userId[r]);
if (missing.length) throw new Error(`No active user for role(s): ${missing.join(", ")}`);

/** First id of each table, used for [id] segments. */
const sample = {
  customers: one("SELECT MIN(id) AS id FROM customers")?.id,
  enquiries: one("SELECT MIN(id) AS id FROM enquiries")?.id,
  quotations: one("SELECT MIN(id) AS id FROM quotations")?.id,
  orders: one("SELECT MIN(id) AS id FROM sales_orders")?.id,
  invoices: one("SELECT MIN(id) AS id FROM invoices")?.id,
  jobs: one("SELECT MIN(id) AS id FROM service_jobs")?.id,
  pos: one("SELECT MIN(id) AS id FROM purchase_orders")?.id,
  suppliers: one("SELECT MIN(id) AS id FROM suppliers")?.id,
  products: one("SELECT MIN(id) AS id FROM products")?.id,
};

function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else if (e.name === "page.tsx" || e.name === "route.ts") out.push(p);
  }
  return out;
}

function sampleFor(urlParts, idx, seg) {
  const parent = urlParts.slice(0, idx).join("/");
  if (parent.endsWith("customers")) return sample.customers;
  if (parent.endsWith("enquiries")) return sample.enquiries;
  if (parent.endsWith("quotations")) return sample.quotations;
  if (parent.endsWith("sales/orders")) return sample.orders;
  if (parent.endsWith("invoices") && parent.includes("sales")) return sample.invoices;
  if (parent.endsWith("service/jobs")) return sample.jobs;
  if (parent.endsWith("procurement/orders")) return sample.pos;
  if (parent.endsWith("suppliers")) return sample.suppliers;
  if (parent.endsWith("products") || parent.endsWith("inventory/stock")) return sample.products;
  throw new Error(`No sample id for ${seg} under /${parent}`);
}

/** Every page/route under (app) -> { url, perm (from the file's own guard), kind } */
const routes = [];
for (const file of walk(APP_DIR)) {
  const rel = path.relative(APP_DIR, path.dirname(file)).split(path.sep).filter(Boolean);
  const parts = rel.map((seg, i) => (seg.startsWith("[") ? String(sampleFor(rel, i, seg)) : seg));
  if (parts.some((p) => p === "undefined" || p === "null")) continue;
  const src = fs.readFileSync(file, "utf8");
  const m = /requirePerm\(\s*"([^"]+)"\s*\)/.exec(src);
  routes.push({ url: "/" + parts.join("/"), perm: m ? m[1] : null, guarded: !!m || /requireUser\(/.test(src), kind: path.basename(file) === "route.ts" ? "csv" : "page" });
}
routes.sort((a, b) => a.url.localeCompare(b.url));

async function fetchFollow(url, cookie) {
  let u = BASE + url;
  const chain = [];
  for (let hop = 0; hop < 4; hop++) {
    const res = await fetch(u, { redirect: "manual", headers: { cookie: `erp_session=${cookie}` } });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location") ?? "";
      chain.push(`${res.status}->${loc.replace(BASE, "")}`);
      await res.arrayBuffer();
      u = new URL(loc, u).href;
      continue;
    }
    const body = await res.text();
    return { status: res.status, body, type: res.headers.get("content-type") ?? "", chain, finalPath: new URL(u).pathname };
  }
  return { status: 599, body: "", type: "", chain, finalPath: "redirect loop" };
}

const problems = [];
for (const r of routes) if (!r.guarded) problems.push(`${r.url}: no requirePerm()/requireUser() found in its source`);
const summary = {};
for (const role of ROLES) {
  const cookie = sessionToken(userId[role]);
  const counts = { 200: 0, 403: 0, 404: 0, 500: 0, other: 0 };
  for (const r of routes) {
    const expectOk = r.perm === null || can(role, r.perm);
    const res = await fetchFollow(r.url, cookie);
    let note = "";
    const bad = (why) => {
      note = why;
      problems.push(`${role.padEnd(9)} ${r.url.padEnd(38)} -> ${res.status} ${res.chain.join(" ")} : ${why}`);
    };
    if (res.status >= 500) bad("server error");
    else if (res.finalPath === "/login") bad("redirected to /login while signed in");
    else if (res.status === 404) bad("404");
    else if (expectOk && res.status !== 200) bad(`expected 200 (guard ${r.perm ?? "any user"})`);
    else if (!expectOk && res.status !== 403) bad(`expected 403 (guard ${r.perm})`);
    else if (res.status === 200 && /data-dgst=/.test(res.body)) bad("streamed render error (data-dgst) inside a Suspense boundary");
    else if (res.status === 200 && r.kind === "csv" && !/text\/csv/.test(res.type)) bad(`not CSV (${res.type})`);
    const key = res.status === 200 || res.status === 403 || res.status === 404 || res.status === 500 ? res.status : res.status >= 500 ? 500 : "other";
    counts[key]++;
    if (VERBOSE && !note) console.log(`${role.padEnd(9)} ${r.url.padEnd(38)} ${res.status} ${res.chain.join(" ")}`);
  }
  summary[role] = counts;
}

// Sidebar entries must lead somewhere the role can open (NAV perm and page guard agree).
for (const n of NAV) {
  const route = routes.find((r) => r.url === n.href);
  if (!route) {
    problems.push(`NAV ${n.href} has no page under src/app/(app)`);
    continue;
  }
  if ((route.perm ?? null) !== (n.perm ?? null) && route.guarded) {
    const differs = ROLES.some((role) => (n.perm === null || can(role, n.perm)) !== (route.perm === null || can(role, route.perm)));
    if (differs) problems.push(`NAV ${n.href}: menu perm ${n.perm} but page guard ${route.perm} give different role sets`);
  }
}
const pageUrls = new Set(routes.filter((r) => r.kind === "page").map((r) => r.url));
const navHrefs = new Set(NAV.map((n) => n.href));
const unlinked = [...pageUrls].filter((u) => !navHrefs.has(u) && !/\/(\d+)(\/|$)/.test(u) && !/\/new$/.test(u));
console.log(`\nChecked ${routes.length} routes x ${ROLES.length} roles against ${BASE}`);
console.table(summary);
if (unlinked.length) console.log("List pages not in the sidebar (informational):", unlinked.join(", "));
if (problems.length) {
  console.log(`\n${problems.length} problem(s):`);
  for (const p of problems) console.log(" - " + p);
  process.exit(1);
}
console.log("\nAll good: no 5xx, no stray 404, 403 exactly where the guard forbids.");
