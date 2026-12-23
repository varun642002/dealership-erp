"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { defineAction } from "@/lib/action";
import { get, run, type DB } from "@/lib/db";
import { UserError } from "@/lib/errors";
import {
  PAY_MODES,
  PO_SOURCES,
  cancelPurchaseOrder,
  createPurchaseOrderDraft,
  markPurchaseOrdered,
  receivePurchaseOrder,
  recordPurchaseInvoice,
  recordSupplierPayment,
} from "@/lib/procurement";
import { zDate, zId, zOptText, zReqText, zRupees } from "@/lib/validation";

function refresh() {
  for (const p of ["/procurement", "/accounts", "/inventory", "/products", "/dashboard"]) revalidatePath(p, "layout");
}

function json<T extends z.ZodType>(inner: T) {
  return z.preprocess((v) => {
    if (typeof v !== "string") return v;
    try {
      return JSON.parse(v);
    } catch {
      return undefined;
    }
  }, inner);
}

const optPhone = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? null : (v ?? null)),
  z.string().trim().regex(/^[+\d][\d\s-]{6,15}$/, "Enter a valid phone number").nullable(),
);
const optGstin = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? null : typeof v === "string" ? v.trim().toUpperCase() : (v ?? null)),
  z.string().regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/, "Enter a valid 15-character GSTIN").nullable(),
);

// Suppliers ---------------------------------------------------------------------------------------------------------
const supplierSchema = z.object({ name: zReqText(120), gstin: optGstin, phone: optPhone, state: zOptText(60) });

function assertUniqueSupplier(db: DB, name: string, exceptId = 0) {
  if (get(db, "SELECT 1 AS x FROM suppliers WHERE name = ? COLLATE NOCASE AND id <> ?", name, exceptId)) {
    throw new UserError("A supplier with this name already exists.", { name: "Already exists" });
  }
}

export const createSupplier = defineAction("suppliers.manage", supplierSchema, ({ db, input, audit }) => {
  assertUniqueSupplier(db, input.name);
  const { lastInsertRowid } = run(db, "INSERT INTO suppliers(name, gstin, phone, state) VALUES(?,?,?,?)", input.name, input.gstin, input.phone, input.state);
  audit({ action: "supplier.create", entity: "supplier", entityId: lastInsertRowid, detail: input });
  refresh();
  return { id: lastInsertRowid };
});

export const updateSupplier = defineAction("suppliers.manage", supplierSchema.extend({ id: zId }), ({ db, input, audit }) => {
  assertUniqueSupplier(db, input.name, input.id);
  const before = get(db, "SELECT name, gstin, phone, state FROM suppliers WHERE id = ?", input.id);
  if (!before) throw new UserError("Supplier not found.");
  run(db, "UPDATE suppliers SET name = ?, gstin = ?, phone = ?, state = ? WHERE id = ?", input.name, input.gstin, input.phone, input.state, input.id);
  audit({ action: "supplier.update", entity: "supplier", entityId: input.id, detail: { before, after: input } });
  refresh();
  return { id: input.id };
});

const linkSchema = z.object({ supplierId: zId, productId: zId });

export const addSupplierProduct = defineAction("suppliers.manage", linkSchema, ({ db, input, audit }) => {
  if (!get(db, "SELECT 1 AS x FROM suppliers WHERE id = ?", input.supplierId)) throw new UserError("Supplier not found.");
  if (!get(db, "SELECT 1 AS x FROM products WHERE id = ?", input.productId)) throw new UserError("Product not found.");
  run(db, "INSERT OR IGNORE INTO supplier_products(supplier_id, product_id) VALUES(?,?)", input.supplierId, input.productId);
  audit({ action: "supplier.product_add", entity: "supplier", entityId: input.supplierId, detail: input });
  refresh();
});

export const removeSupplierProduct = defineAction("suppliers.manage", linkSchema, ({ db, input, audit }) => {
  run(db, "DELETE FROM supplier_products WHERE supplier_id = ? AND product_id = ?", input.supplierId, input.productId);
  audit({ action: "supplier.product_remove", entity: "supplier", entityId: input.supplierId, detail: input });
  refresh();
});

// Purchase orders ---------------------------------------------------------------------------------------------------
const poSchema = z.object({
  supplierId: zId,
  source: z.enum(PO_SOURCES).default("manual"),
  intent: z.enum(["draft", "ordered"]).default("draft"),
  expectedDate: z.preprocess((v) => (v === "" ? null : v), zDate.nullable().optional()),
  lines: json(
    z
      .array(z.object({ productId: zId, qty: z.coerce.number().int().positive("Quantity must be at least 1").max(100000), unitCost: zRupees }))
      .min(1, "Add at least one product")
      .max(100),
  ),
});

export const createPurchaseOrder = defineAction("purchases.manage", poSchema, ({ db, user, input, audit }) => {
  const po = createPurchaseOrderDraft(db, {
    supplierId: input.supplierId,
    lines: input.lines,
    source: input.source,
    userId: user.id,
    expectedDate: input.expectedDate || undefined,
  });
  if (input.intent === "ordered") markPurchaseOrdered(db, po.id);
  audit({ action: "purchase_order.create", entity: "purchase_order", entityId: po.id, detail: { no: po.no, total: po.total, status: input.intent, source: input.source, lines: input.lines } });
  refresh();
  return { id: po.id, no: po.no };
});

const poIdSchema = z.object({ poId: zId });

export const markOrdered = defineAction("purchases.manage", poIdSchema, ({ db, input, audit }) => {
  markPurchaseOrdered(db, input.poId);
  audit({ action: "purchase_order.ordered", entity: "purchase_order", entityId: input.poId });
  refresh();
});

export const cancelOrder = defineAction("purchases.manage", poIdSchema, ({ db, input, audit }) => {
  cancelPurchaseOrder(db, input.poId);
  audit({ action: "purchase_order.cancel", entity: "purchase_order", entityId: input.poId });
  refresh();
});

const receiveSchema = z.object({
  poId: zId,
  units: json(
    z
      .array(
        z.object({
          itemId: zId,
          chassisNo: z.string().trim().min(1, "Chassis number is required").max(60),
          serialNo: zOptText(60),
          engineNo: zOptText(60),
          mfgYear: z.preprocess(
            (v) => (v === "" || v == null ? null : v),
            z.coerce.number().int().min(1990).max(new Date().getFullYear() + 1).nullable(),
          ),
        }),
      )
      .max(500),
  ).default([]),
});

export const receiveOrder = defineAction("purchases.manage", receiveSchema, ({ db, user, input, audit }) => {
  const r = receivePurchaseOrder(db, { poId: input.poId, units: input.units, userId: user.id });
  audit({
    action: "purchase_order.receive",
    entity: "purchase_order",
    entityId: input.poId,
    detail: { lines: r.lines, units: input.units.map((u) => ({ itemId: u.itemId, chassisNo: u.chassisNo.toUpperCase() })) },
  });
  refresh();
  return r;
});

// Supplier invoices and payments ------------------------------------------------------------------------------------
const invoiceSchema = z.object({
  poId: zId,
  supplierInvoiceNo: zReqText(60),
  date: zDate,
  amount: zRupees.refine((v) => v > 0, "Enter the invoice amount"),
});

export const recordInvoice = defineAction("purchases.manage", invoiceSchema, ({ db, input, audit }) => {
  const r = recordPurchaseInvoice(db, input);
  audit({ action: "purchase_invoice.record", entity: "purchase_invoice", entityId: r.id, detail: input });
  refresh();
  return r;
});

const paymentSchema = z.object({
  poId: zId,
  amount: zRupees.refine((v) => v > 0, "Enter the amount paid"),
  mode: z.enum(PAY_MODES),
  date: zDate,
});

export const recordPayment = defineAction("purchases.manage", paymentSchema, ({ db, input, audit }) => {
  const r = recordSupplierPayment(db, input);
  audit({ action: "supplier_payment.record", entity: "purchase_order", entityId: input.poId, detail: { ...input, paymentId: r.id } });
  refresh();
  return r;
});
