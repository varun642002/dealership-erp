import test from "node:test";
import assert from "node:assert/strict";
import { computeInvoice, computeLine, isInterState } from "../src/lib/gst.ts";
import { amountInWords, toPaise, formatINR } from "../src/lib/money.ts";

test("intra-state splits tax into CGST and SGST", () => {
  const l = computeLine({ qty: 1, rate: 100000_00, gstRate: 12 }, false);
  assert.deepEqual(l, { taxable: 100000_00, cgst: 6000_00, sgst: 6000_00, igst: 0, total: 112000_00 });
});

test("inter-state uses IGST only", () => {
  const l = computeLine({ qty: 2, rate: 50000_00, gstRate: 18 }, true);
  assert.equal(l.igst, 18000_00);
  assert.equal(l.cgst + l.sgst, 0);
  assert.equal(l.total, 118000_00);
});

test("odd paise tax: CGST + SGST always equals total tax", () => {
  const l = computeLine({ qty: 1, rate: 101, gstRate: 5 }, false);
  assert.equal(l.cgst + l.sgst, Math.round((101 * 5) / 100));
  assert.equal(l.total, l.taxable + l.cgst + l.sgst);
});

test("state comparison is case-insensitive; missing state is intra-state", () => {
  assert.equal(isInterState("tamil  nadu", "Tamil Nadu"), false);
  assert.equal(isInterState("Karnataka", "Tamil Nadu"), true);
  assert.equal(isInterState(null, "Tamil Nadu"), false);
});

test("computeInvoice totals lines and picks IGST by state", () => {
  const inv = computeInvoice(
    [
      { qty: 1, rate: 700000_00, gstRate: 12 },
      { qty: 2, rate: 2450_00, gstRate: 18 },
    ],
    "Karnataka",
    "Tamil Nadu",
  );
  assert.equal(inv.isIgst, true);
  assert.equal(inv.taxable, 704900_00);
  assert.equal(inv.igst, 84000_00 + 882_00);
  assert.equal(inv.total, inv.taxable + inv.igst);
});

test("money helpers", () => {
  assert.equal(toPaise("1,25,000.50"), 12500050);
  assert.equal(toPaise(19.99), 1999);
  assert.match(formatINR(12345678), /1,23,456\.78/);
  assert.equal(amountInWords(12345050), "Rupees One Lakh Twenty Three Thousand Four Hundred Fifty and Fifty Paise Only");
  assert.equal(amountInWords(0), "Rupees Zero Only");
});
