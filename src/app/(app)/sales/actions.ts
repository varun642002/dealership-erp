"use server";

import { z } from "zod";
import { defineAction } from "@/lib/action";
import { UserError } from "@/lib/errors";
import {
  PAYMENT_MODES,
  SALE_TYPES,
  canCancelInvoice,
  cancelInvoiceCore,
  cancelOrderCore,
  confirmOrderCore,
  convertQuotationToOrderCore,
  createInvoiceCore,
  createQuotationCore,
  markDeliveredCore,
  recordPaymentCore,
  setQuotationStatusCore,
  updateQuotationCore,
} from "@/lib/sales";
import { todayISO } from "@/lib/dates";
import { zDate, zId, zOptId, zOptText, zRupees } from "@/lib/validation";

const REVALIDATE = ["/sales/quotations", "/sales/orders", "/sales/invoices", "/sales/payments", "/dashboard"];

const emptyToNull = (v: unknown) => (v === "" || v === undefined ? null : v);
const zOptDate = z.preprocess(emptyToNull, zDate.nullable());
const zMoney = z.preprocess((v) => (v === undefined || v === null ? "" : v), zRupees);

/** Lines are posted as one JSON string field (amounts already in paise). */
const lineSchema = z.object({
  productId: z.number().int().positive(),
  machineUnitId: z.number().int().positive().nullable().optional(),
  qty: z.number().int().positive(),
  rate: z.number().int().min(0),
  discount: z.number().int().min(0).optional(),
});
const zLines = z.preprocess(
  (v) => {
    if (typeof v !== "string") return v;
    try {
      return JSON.parse(v);
    } catch {
      return null;
    }
  },
  z.array(lineSchema).min(1, "Add at least one item").max(60, "Too many items"),
);

// ---------------------------------------------------------------- quotations

const quotationSchema = z.object({
  id: zOptId,
  customerId: zId,
  date: zDate,
  validUntil: zOptDate,
  status: z.enum(["draft", "sent"]).default("draft"),
  enquiryId: zOptId,
  lines: zLines,
});

export const saveQuotation = defineAction(
  "sales.create",
  quotationSchema,
  ({ db, user, input, audit }) => {
    const base = {
      customerId: input.customerId,
      date: input.date,
      validUntil: input.validUntil,
      status: input.status,
      lines: input.lines,
      userId: user.id,
      actorRole: user.role,
    };
    const r = input.id ? updateQuotationCore(db, input.id, base) : createQuotationCore(db, { ...base, enquiryId: input.enquiryId });
    audit({
      action: input.id ? "quotation.update" : "quotation.create",
      entity: "quotation",
      entityId: r.id,
      detail: { no: r.no, customerId: input.customerId, total: r.total, status: input.status, items: input.lines.length },
    });
    return { id: r.id, no: r.no };
  },
  { revalidate: REVALIDATE },
);

export const setQuotationStatus = defineAction(
  "sales.create",
  z.object({ id: zId, status: z.enum(["sent", "accepted", "rejected"]) }),
  ({ db, input, audit }) => {
    const r = setQuotationStatusCore(db, input.id, input.status);
    audit({ action: "quotation.status", entity: "quotation", entityId: input.id, detail: { no: r.no, from: r.from, to: input.status } });
    return { id: input.id };
  },
  { revalidate: REVALIDATE },
);

export const convertQuotation = defineAction(
  "sales.create",
  z.object({ id: zId }),
  ({ db, user, input, audit }) => {
    const r = convertQuotationToOrderCore(db, input.id, user.id);
    audit({ action: "order.create", entity: "sales_order", entityId: r.id, detail: { no: r.no, quotationId: input.id } });
    return { id: r.id, no: r.no };
  },
  { revalidate: REVALIDATE },
);

// -------------------------------------------------------------------- orders

export const confirmOrder = defineAction(
  "sales.create",
  z.object({ id: zId }),
  ({ db, input, audit }) => {
    const r = confirmOrderCore(db, input.id);
    audit({ action: "order.confirm", entity: "sales_order", entityId: input.id, detail: { no: r.no, reservedMachines: r.reserved } });
    return { id: input.id };
  },
  { revalidate: REVALIDATE },
);

export const cancelOrder = defineAction(
  "sales.create",
  z.object({ id: zId }),
  ({ db, input, audit }) => {
    const r = cancelOrderCore(db, input.id);
    audit({ action: "order.cancel", entity: "sales_order", entityId: input.id, detail: { no: r.no } });
    return { id: input.id };
  },
  { revalidate: REVALIDATE },
);

// ------------------------------------------------------------------ invoices

const invoiceSchema = z.object({
  customerId: zId,
  date: zDate,
  saleType: z.enum(SALE_TYPES).default("cash"),
  financeProvider: zOptText(100),
  loanAmount: zMoney,
  subsidyScheme: zOptText(100),
  subsidyAmount: zMoney,
  quotationId: zOptId,
  orderId: zOptId,
  enquiryId: zOptId,
  lines: zLines,
});

export const createInvoice = defineAction(
  "sales.create",
  invoiceSchema,
  ({ db, user, input, audit }) => {
    const r = createInvoiceCore(db, { ...input, userId: user.id, actorRole: user.role });
    audit({
      action: "invoice.create",
      entity: "invoice",
      entityId: r.id,
      detail: {
        no: r.no,
        customerId: input.customerId,
        total: r.total,
        saleType: input.saleType,
        orderId: input.orderId,
        items: input.lines.length,
        enquiryWon: r.enquiryWon,
      },
    });
    return { id: r.id, no: r.no };
  },
  { revalidate: [...REVALIDATE, "/products", "/inventory/stock"] },
);

const paymentSchema = z.object({
  invoiceId: zId,
  amount: zRupees,
  mode: z.enum(PAYMENT_MODES),
  refNo: zOptText(60),
  date: zDate,
});

export const recordPayment = defineAction(
  "payments.record",
  paymentSchema,
  ({ db, user, input, audit }) => {
    const r = recordPaymentCore(db, { ...input, userId: user.id });
    audit({
      action: "payment.record",
      entity: "invoice",
      entityId: input.invoiceId,
      detail: { invoiceNo: r.invoiceNo, paymentId: r.id, amount: input.amount, mode: input.mode, refNo: input.refNo, balance: r.balance, status: r.status },
    });
    return { id: input.invoiceId, balance: r.balance };
  },
  { revalidate: REVALIDATE },
);

export const markDelivered = defineAction(
  "sales.create",
  z.object({ id: zId, date: z.preprocess((v) => (v === "" || v == null ? todayISO() : v), zDate) }),
  ({ db, input, audit }) => {
    const r = markDeliveredCore(db, input.id, input.date);
    audit({ action: "invoice.deliver", entity: "invoice", entityId: input.id, detail: { no: r.invoiceNo, date: input.date, warranties: r.warranties } });
    return { id: input.id };
  },
  { revalidate: REVALIDATE },
);

export const cancelInvoice = defineAction(
  "sales.create",
  z.object({ id: zId }),
  ({ db, user, input, audit }) => {
    if (!canCancelInvoice(user.role)) throw new UserError("Only the administrator or manager can cancel an invoice.");
    const r = cancelInvoiceCore(db, input.id, user.id);
    audit({ action: "invoice.cancel", entity: "invoice", entityId: input.id, detail: { no: r.invoiceNo } });
    return { id: input.id };
  },
  { revalidate: [...REVALIDATE, "/products", "/inventory/stock"] },
);
