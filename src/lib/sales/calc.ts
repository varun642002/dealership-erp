import { computeInvoice, type InvoiceTotals } from "@/lib/gst";

/** Pure sales helpers (no server-only imports) - safe to use from client components. */

/** Sales staff (roles without catalog.edit) may discount at most this percent below the product's base price. */
export const MAX_DISCOUNT_PCT_STAFF = 5;

export const SALE_TYPES = ["cash", "credit", "finance"] as const;
export type SaleType = (typeof SALE_TYPES)[number];

export const PAYMENT_MODES = ["cash", "upi", "bank", "cheque", "finance"] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number];

export type CalcLine = { qty: number; rate: number; discount: number; gstRate: number };

export function computeDoc(lines: CalcLine[], customerState: string | null | undefined, dealerState: string | null | undefined): InvoiceTotals {
  return computeInvoice(
    lines.map((l) => ({ qty: l.qty, rate: l.rate, gstRate: l.gstRate, discount: l.discount })),
    customerState,
    dealerState,
  );
}

export function paymentStatusFor(total: number, paid: number): "unpaid" | "partial" | "paid" {
  if (total > 0 && paid >= total) return "paid";
  if (paid > 0) return "partial";
  return "unpaid";
}

/** ISO date + whole months, clamping to the last day of the target month (31 Jan + 1 month = 28/29 Feb). */
export function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  const total = m - 1 + months;
  const year = y + Math.floor(total / 12);
  const month = ((total % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const day = Math.min(d, lastDay);
  return `${String(year).padStart(4, "0")}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Discount implied by a stored line (items have no discount column): qty*rate - taxable. */
export function impliedDiscount(qty: number, rate: number, taxable: number): number {
  return Math.max(0, Math.round(qty * rate) - taxable);
}

/** Cancelling an invoice reverses stock, so it is limited to the owner/manager roles. */
export function canCancelInvoice(role: string | null | undefined): boolean {
  return role === "admin" || role === "manager";
}
