/** Pure GST maths. All amounts in integer paise. Rates are percentages (e.g. 12 or 18). */

export type LineInput = {
  qty: number;
  /** unit rate in paise, excluding GST */
  rate: number;
  gstRate: number;
  /** optional line discount in paise (applied before tax) */
  discount?: number;
};

export type LineResult = {
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
};

export function computeLine(input: LineInput, isIgst: boolean): LineResult {
  const taxable = Math.max(0, Math.round(input.qty * input.rate) - Math.round(input.discount ?? 0));
  const tax = Math.round((taxable * input.gstRate) / 100);
  if (isIgst) {
    return { taxable, cgst: 0, sgst: 0, igst: tax, total: taxable + tax };
  }
  const cgst = Math.floor(tax / 2);
  const sgst = tax - cgst;
  return { taxable, cgst, sgst, igst: 0, total: taxable + cgst + sgst };
}

export type InvoiceTotals = {
  isIgst: boolean;
  lines: LineResult[];
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
};

/** Case/space-insensitive state comparison. Missing customer state is treated as intra-state. */
export function isInterState(customerState: string | null | undefined, dealerState: string | null | undefined): boolean {
  const norm = (s: string | null | undefined) => (s ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  const c = norm(customerState);
  const d = norm(dealerState);
  if (!c || !d) return false;
  return c !== d;
}

export function computeInvoice(
  items: LineInput[],
  customerState: string | null | undefined,
  dealerState: string | null | undefined,
): InvoiceTotals {
  const isIgst = isInterState(customerState, dealerState);
  const lines = items.map((i) => computeLine(i, isIgst));
  const sum = (k: keyof LineResult) => lines.reduce((s, l) => s + l[k], 0);
  return {
    isIgst,
    lines,
    taxable: sum("taxable"),
    cgst: sum("cgst"),
    sgst: sum("sgst"),
    igst: sum("igst"),
    total: sum("total"),
  };
}
