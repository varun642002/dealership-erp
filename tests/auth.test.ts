import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { register } from "node:module";

// Loader: maps "@/..." to src/ and stubs "server-only" (Next provides both at build time).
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
  if (spec === "next/headers") return { url: "data:text/javascript,export const cookies=async()=>({get(){},set(){},delete(){}})", shortCircuit: true };
  if (spec === "next/navigation") return { url: "data:text/javascript,export const redirect=()=>{};export const forbidden=()=>{}", shortCircuit: true };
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

const schema = fs.readFileSync(path.join(srcDir, "lib", "db", "schema.sql"), "utf8");

test("session cookie carries the session version and old formats fail verification", async () => {
  const { makeSessionToken, verifySessionToken } = await import("@/lib/auth");
  const now = Date.now();
  const { token } = makeSessionToken(7, 3, now);
  assert.deepEqual(verifySessionToken(token, now + 1000), { id: 7, version: 3 });
  assert.equal(verifySessionToken(token, now + 13 * 3600_000), null, "expired");
  assert.equal(verifySessionToken(undefined), null);

  const parts = token.split(".");
  assert.equal(verifySessionToken([parts[0], "4", parts[2], parts[3]].join("."), now), null, "version is covered by the signature");
  assert.equal(verifySessionToken([parts[0], parts[1], parts[2], parts[3].slice(0, -2) + "xx"].join("."), now), null);
  assert.equal(verifySessionToken(`${parts[0]}.${parts[2]}.${parts[3]}`, now), null, "old 3-part format");
  assert.equal(verifySessionToken(token + ".x", now), null);
});

test("migrate adds users.session_version to an existing database and is idempotent", async () => {
  const { migrate } = await import("@/lib/db");
  const db = new DatabaseSync(":memory:");
  db.exec(
    `CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE,
       password_hash TEXT NOT NULL, role TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, must_change_pw INTEGER NOT NULL DEFAULT 0,
       failed_logins INTEGER NOT NULL DEFAULT 0, locked_until TEXT, last_login_at TEXT, created_at TEXT NOT NULL DEFAULT '')`,
  );
  db.prepare("INSERT INTO users(name,email,password_hash,role) VALUES('A','a@x.test','h','admin')").run();
  migrate(db);
  migrate(db);
  const row = db.prepare("SELECT session_version AS v FROM users").get() as { v: number };
  assert.equal(row.v, 0);
  db.close();
});

test("seed: demo users only in demo mode; production without admin env seeds settings only and warns", async () => {
  const { seed } = await import("@/lib/db/seed/core");
  const env = process.env as Record<string, string | undefined>;
  const saved = { NODE_ENV: env.NODE_ENV, ERP_SEED_DEMO: env.ERP_SEED_DEMO, ERP_ADMIN_EMAIL: env.ERP_ADMIN_EMAIL };
  const fresh = () => {
    const db = new DatabaseSync(":memory:");
    db.exec(schema);
    return db;
  };
  const userCount = (db: DatabaseSync) => (db.prepare("SELECT COUNT(*) AS n FROM users").get() as { n: number }).n;
  const warn = console.warn;
  const warnings: string[] = [];
  console.warn = (m: string) => void warnings.push(m);
  try {
    env.NODE_ENV = "development";
    let db = fresh();
    await seed(db as never);
    assert.equal(userCount(db), 6);

    env.NODE_ENV = "production";
    delete env.ERP_SEED_DEMO;
    delete env.ERP_ADMIN_EMAIL;
    db = fresh();
    await seed(db as never);
    assert.equal(userCount(db), 0);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /ERP_ADMIN_EMAIL/);
    assert.ok((db.prepare("SELECT COUNT(*) AS n FROM settings").get() as { n: number }).n > 0);
    await seed(db as never); // next boot with still no users must not fail on existing settings

    env.ERP_SEED_DEMO = "1";
    db = fresh();
    await seed(db as never);
    assert.equal(userCount(db), 6);
  } finally {
    console.warn = warn;
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete env[k];
      else env[k] = v;
    }
  }
});

test("signing key is never derived from the working directory", () => {
  const src = fs.readFileSync(path.join(srcDir, "lib", "auth.ts"), "utf8");
  assert.doesNotMatch(src, /erp-dev-only/);
  assert.match(src, /\.auth-key/);
});
