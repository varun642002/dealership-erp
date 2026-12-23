import test from "node:test";
import assert from "node:assert/strict";
import { GENERIC_LOGIN_ERROR, createThrottle, safeNext } from "../src/lib/login-guard.ts";

test("safeNext keeps same-origin paths and falls back otherwise", () => {
  assert.equal(safeNext("/sales/invoices?page=2"), "/sales/invoices?page=2");
  assert.equal(safeNext("/products/5#top"), "/products/5#top");
  for (const bad of [
    "//evil.com",
    "/\\evil.com",
    "\\evil.com",
    "/%5Cevil.com",
    "/%5cevil.com",
    "/%2F%2Fevil.com",
    "/\tevil.com",
    "/\n/evil.com",
    "/\u0000x",
    "/%0d%0aSet-Cookie:x",
    "https://evil.com",
    "http://evil.com/x",
    "javascript:alert(1)",
    "evil.com",
    "",
    "/login",
    "/login?next=/x",
    "/%E0%A4%A",
  ]) {
    assert.equal(safeNext(bad), "/dashboard", JSON.stringify(bad));
  }
  assert.equal(safeNext(null), "/dashboard");
  assert.equal(safeNext(undefined), "/dashboard");
  assert.equal(safeNext(5), "/dashboard");
});

test("throttle: allows max attempts per window per key, then resets", () => {
  const t = createThrottle(3, 1000, 100);
  const k = "a@x.test";
  assert.deepEqual([1, 2, 3, 4, 5].map(() => t.hit(k, 0)), [true, true, true, false, false]);
  assert.equal(t.hit("b@x.test", 0), true); // other keys unaffected
  assert.equal(t.hit(k, 999), false);
  assert.equal(t.hit(k, 1000), true); // window over
  t.clear(k);
  assert.equal(t.hit(k, 1001), true);
});

test("throttle map stays bounded: expired entries purged first, then the oldest evicted", () => {
  const t = createThrottle(10, 1000, 5);
  for (let i = 0; i < 5; i++) t.hit(`k${i}`, i);
  assert.equal(t.size(), 5);
  t.hit("fresh", 2000); // all five expired -> purged
  assert.equal(t.size(), 1);
  for (let i = 0; i < 50; i++) t.hit(`u${i}`, 2001);
  assert.ok(t.size() <= 5);
  assert.equal(t.hit("u49", 2002), true); // newest keys survive
});

test("generic login error does not reveal whether the account exists or is locked", () => {
  assert.match(GENERIC_LOGIN_ERROR, /Invalid email or password.*locked/);
});
