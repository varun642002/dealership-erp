"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Search, Trash2 } from "lucide-react";
import { Alert, Avatar, Badge, Button, Card, FormField, Input, Select, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { ActionResult } from "@/lib/action";
import { amountInWords, formatINR, toPaise } from "@/lib/money";
import { computeDoc, SALE_TYPES } from "@/lib/sales/calc";
import type { PickCustomer, PickProduct, PickUnit } from "@/lib/sales/queries";
import { createInvoice, saveQuotation } from "@/app/(app)/sales/actions";

type State = ActionResult<{ id: number; no: string }> | null;

export type InitialLine = {
  productId: number;
  machineUnitId: number | null;
  qty: number;
  /** paise */
  rate: number;
  /** paise */
  discount: number;
};

export type DocEditorInitial = {
  id?: number;
  customerId?: number | null;
  date: string;
  validUntil?: string | null;
  lines: InitialLine[];
  enquiryId?: number | null;
  quotationId?: number | null;
  orderId?: number | null;
  saleType?: string;
};

type Line = {
  key: number;
  label: string;
  productId: number | null;
  unitId: number | null;
  qty: string;
  rate: string;
  discount: string;
};

const rupees = (paise: number) => (paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2));
const productLabel = (p: PickProduct) => `${p.name} (${p.sku})`;
const SALE_LABEL: Record<string, string> = { cash: "Cash", credit: "Credit", finance: "Finance" };
const SALE_HINT: Record<string, string> = {
  cash: "Paid in full at billing.",
  credit: "Pay later: the balance stays outstanding until payments are recorded.",
  finance: "Part of the sale is funded by a bank or NBFC loan. Add the lender and loan amount below.",
};

export function DocEditor({
  mode,
  customers,
  products,
  units,
  dealerState,
  initial,
  today,
}: {
  mode: "quotation" | "invoice";
  customers: PickCustomer[];
  products: PickProduct[];
  units: PickUnit[];
  dealerState: string;
  initial: DocEditorInitial;
  today: string;
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState<State, FormData>(mode === "quotation" ? saveQuotation : createInvoice, null);

  const customerLabels = useMemo(() => {
    const seen = new Map<string, number>();
    const out = new Map<number, string>();
    for (const c of customers) {
      const base = `${c.name} - ${c.phone}`;
      const n = (seen.get(base) ?? 0) + 1;
      seen.set(base, n);
      out.set(c.id, n > 1 ? `${base} (#${c.id})` : base);
    }
    return out;
  }, [customers]);
  const customerByLabel = useMemo(() => new Map([...customerLabels].map(([id, l]) => [l, customers.find((c) => c.id === id)!])), [customerLabels, customers]);
  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const productByLabel = useMemo(() => new Map(products.map((p) => [productLabel(p), p])), [products]);

  const [customerId, setCustomerId] = useState<number | null>(initial.customerId ?? null);
  const [customerText, setCustomerText] = useState(initial.customerId ? (customerLabels.get(initial.customerId) ?? "") : "");
  const [saleType, setSaleType] = useState(initial.saleType ?? "cash");
  const [keySeq, setKeySeq] = useState(initial.lines.length + 1);
  const [lines, setLines] = useState<Line[]>(() =>
    initial.lines.length
      ? initial.lines.map((l, i) => {
          const p = productById.get(l.productId);
          return {
            key: i,
            label: p ? productLabel(p) : "",
            productId: p ? p.id : null,
            unitId: l.machineUnitId,
            qty: String(l.qty),
            rate: rupees(l.rate),
            discount: l.discount ? rupees(l.discount) : "",
          };
        })
      : [{ key: 0, label: "", productId: null, unitId: null, qty: "1", rate: "", discount: "" }],
  );

  const customer = customers.find((c) => c.id === customerId) ?? null;

  const parsed = lines.map((l) => {
    const product = l.productId ? productById.get(l.productId) : undefined;
    const qty = Math.max(0, Math.floor(Number(l.qty) || 0));
    return { line: l, product, qty, rate: toPaise(l.rate || 0), discount: toPaise(l.discount || 0) };
  });
  const valid = parsed.filter((x) => x.product && x.qty > 0 && (!x.product.serialized || x.line.unitId));
  const totals = computeDoc(
    parsed.map((x) => ({ qty: x.qty, rate: x.rate, discount: x.discount, gstRate: x.product?.gst_rate ?? 0 })),
    customer?.state,
    dealerState,
  );
  const linesJson = JSON.stringify(
    valid.map((x) => ({
      productId: x.product!.id,
      machineUnitId: x.product!.serialized ? x.line.unitId : null,
      qty: x.qty,
      rate: x.rate,
      discount: x.discount,
    })),
  );

  const fe = state?.fieldErrors;
  useEffect(() => {
    if (!state?.ok || !state.data) return;
    router.push(mode === "quotation" ? `/sales/quotations/${state.data.id}?saved=1` : `/sales/invoices/${state.data.id}?created=1`);
  }, [state, mode, router]);

  function patch(key: number, p: Partial<Line>) {
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...p } : l)));
  }

  function pickProduct(key: number, text: string) {
    const p = productByLabel.get(text);
    if (!p) return patch(key, { label: text, productId: null, unitId: null });
    patch(key, { label: text, productId: p.id, unitId: null, qty: "1", rate: rupees(p.base_price), discount: "" });
  }

  function pickCustomer(text: string) {
    setCustomerText(text);
    setCustomerId(customerByLabel.get(text)?.id ?? null);
  }

  const usedUnits = new Set(lines.map((l) => l.unitId).filter((u): u is number => u != null));
  const inter = totals.isIgst;
  const canSubmit = Boolean(customerId) && valid.length > 0 && valid.length === lines.filter((l) => l.productId || l.label).length;

  return (
    <form action={formAction} className="space-y-5">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      {initial.enquiryId && <input type="hidden" name="enquiryId" value={initial.enquiryId} />}
      {initial.quotationId && <input type="hidden" name="quotationId" value={initial.quotationId} />}
      {initial.orderId && <input type="hidden" name="orderId" value={initial.orderId} />}
      <input type="hidden" name="customerId" value={customerId ?? ""} />
      <input type="hidden" name="lines" value={linesJson} />
      {mode === "invoice" && <input type="hidden" name="saleType" value={saleType} />}

      {state && !state.ok && state.error && <Alert tone="danger">{state.error}</Alert>}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-5">
          <Card title="Customer" description="Who this document is for. The customer's state decides the GST split.">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <FormField
                  label="Customer"
                  htmlFor="d-customer"
                  error={fe?.customerId}
                  hint={customer ? undefined : "Type a name or phone number and pick from the list"}
                  required
                >
                  <Input
                    id="d-customer"
                    list="customer-list"
                    value={customerText}
                    onChange={(e) => pickCustomer(e.target.value)}
                    placeholder="Search customer..."
                    autoComplete="off"
                    disabled={Boolean(initial.orderId)}
                    leadingIcon={<Search size={16} />}
                    invalid={Boolean(fe?.customerId)}
                  />
                </FormField>
                <datalist id="customer-list">
                  {customers.map((c) => (
                    <option key={c.id} value={customerLabels.get(c.id)} />
                  ))}
                </datalist>
              </div>
              {customer && (
                <div className="flex items-center gap-3 rounded-xl border border-line-soft bg-surface-2 p-3 sm:col-span-2">
                  <Avatar name={customer.name} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-body font-medium text-ink">{customer.name}</p>
                    <p className="truncate text-small text-muted">
                      {[customer.phone, customer.village, customer.state ?? "State not set"].filter(Boolean).join(" | ")}
                    </p>
                  </div>
                  <Badge tone={inter ? "info" : "success"} size="sm">{inter ? "Inter-state" : "Intra-state"}</Badge>
                </div>
              )}
              <FormField label={mode === "quotation" ? "Quotation date" : "Invoice date"} htmlFor="d-date" error={fe?.date} required>
                <Input id="d-date" name="date" type="date" required defaultValue={initial.date} max={mode === "invoice" ? today : undefined} invalid={Boolean(fe?.date)} />
              </FormField>
              {mode === "quotation" && (
                <FormField label="Valid until" htmlFor="d-valid" error={fe?.validUntil} optional>
                  <Input id="d-valid" name="validUntil" type="date" defaultValue={initial.validUntil ?? ""} invalid={Boolean(fe?.validUntil)} />
                </FormField>
              )}
            </div>
          </Card>

          {mode === "invoice" && (
            <Card title="Sale type" description="How the customer is paying. Loan and subsidy details appear when they apply.">
              <div className="space-y-4">
                <div role="radiogroup" aria-label="Sale type" className="grid grid-cols-3 gap-1 rounded-xl bg-stone-100 p-1 sm:inline-grid sm:w-auto">
                  {SALE_TYPES.map((t) => (
                    <button
                      key={t}
                      type="button"
                      role="radio"
                      aria-checked={saleType === t}
                      onClick={() => setSaleType(t)}
                      className={cn(
                        "h-9 rounded-lg px-5 text-body font-medium transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand-500/35",
                        saleType === t ? "bg-surface text-brand-800 shadow-sm" : "text-muted hover:text-ink",
                      )}
                    >
                      {SALE_LABEL[t]}
                    </button>
                  ))}
                </div>
                {fe?.saleType && <p className="text-label text-danger-ink">{fe.saleType}</p>}
                <p className="text-small text-muted">{SALE_HINT[saleType] ?? ""}</p>
                {saleType === "finance" && (
                  <div className="grid gap-4 border-t border-line-soft pt-4 sm:grid-cols-2">
                    <FormField label="Finance provider" htmlFor="d-fin" error={fe?.financeProvider}>
                      <Input id="d-fin" name="financeProvider" maxLength={100} placeholder="Bank or NBFC name" invalid={Boolean(fe?.financeProvider)} />
                    </FormField>
                    <FormField label="Loan amount" htmlFor="d-loan" error={fe?.loanAmount}>
                      <Input id="d-loan" name="loanAmount" inputMode="decimal" prefix="₹" placeholder="0" invalid={Boolean(fe?.loanAmount)} />
                    </FormField>
                  </div>
                )}
                <div className="grid gap-4 border-t border-line-soft pt-4 sm:grid-cols-2">
                  <FormField label="Subsidy scheme" htmlFor="d-sub" error={fe?.subsidyScheme} optional>
                    <Input id="d-sub" name="subsidyScheme" maxLength={100} placeholder="e.g. SMAM" invalid={Boolean(fe?.subsidyScheme)} />
                  </FormField>
                  <FormField label="Subsidy amount" htmlFor="d-subamt" error={fe?.subsidyAmount} optional>
                    <Input id="d-subamt" name="subsidyAmount" inputMode="decimal" prefix="₹" placeholder="0" invalid={Boolean(fe?.subsidyAmount)} />
                  </FormField>
                </div>
              </div>
            </Card>
          )}
        </div>

        <div className="lg:sticky lg:top-20">
          <Card title="Totals" description={`${valid.length} of ${lines.length} ${lines.length === 1 ? "item" : "items"} ready`}>
            <dl className="space-y-2.5 text-body tabular-nums">
              <Row label="Taxable value" value={formatINR(totals.taxable)} />
              {inter ? (
                <Row label="IGST" value={formatINR(totals.igst)} />
              ) : (
                <>
                  <Row label="CGST" value={formatINR(totals.cgst)} />
                  <Row label="SGST" value={formatINR(totals.sgst)} />
                </>
              )}
              <div className="flex items-center justify-between border-t border-line pt-3 text-section font-semibold text-ink">
                <dt>Total</dt>
                <dd>{formatINR(totals.total)}</dd>
              </div>
            </dl>
            {totals.total > 0 && (
              <p className="mt-3 rounded-lg bg-surface-2 px-3 py-2 text-small leading-relaxed text-muted">
                <span className="font-medium text-ink">In words: </span>
                {amountInWords(totals.total)}
              </p>
            )}
            <p className="mt-3 text-small text-muted">
              {customer
                ? inter
                  ? `Inter-state supply (${customer.state ?? "?"} to ${dealerState}): IGST applies.`
                  : `Intra-state supply (${dealerState}): CGST + SGST apply.`
                : "Select a customer to apply the right GST split."}
            </p>
          </Card>
        </div>
      </div>

      <div className="space-y-5">
          <Card
            title="Items"
            description="Machines are picked by chassis number. Rates exclude GST."
            padding="none"
            actions={
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setLines((ls) => [...ls, { key: keySeq, label: "", productId: null, unitId: null, qty: "1", rate: "", discount: "" }]);
                  setKeySeq((k) => k + 1);
                }}
              >
                <Plus size={14} /> Add item
              </Button>
            }
          >
            <datalist id="product-list">
              {products.map((p) => (
                <option key={p.id} value={productLabel(p)} label={p.kind === "machine" ? "Machine" : "Spare part"} />
              ))}
            </datalist>
            <Table className="min-w-[860px] [&_td]:px-2 [&_td]:align-top [&_th]:px-2">
              <THead>
                <tr>
                  <TH className="w-8">#</TH>
                  <TH className="min-w-[220px]">Product or part</TH>
                  <TH className="min-w-[140px]">Serial / chassis no.</TH>
                  <TH numeric className="w-24 min-w-[84px]">Qty</TH>
                  <TH numeric className="w-36 min-w-[110px]">Rate</TH>
                  <TH numeric className="w-32 min-w-[100px]">Discount</TH>
                  <TH numeric className="w-20 min-w-[80px]">GST</TH>
                  <TH numeric className="w-32 min-w-[104px]">Amount</TH>
                  <TH className="w-10"><span className="sr-only">Remove</span></TH>
                </tr>
              </THead>
              <TBody>
                {parsed.map(({ line, product, qty, rate, discount }, idx) => {
                  const t = totals.lines[idx];
                  const productUnits = product?.serialized ? units.filter((u) => u.product_id === product.id && (u.id === line.unitId || !usedUnits.has(u.id))) : [];
                  const overStock = mode === "invoice" && product && !product.serialized && qty > product.stock_qty;
                  const overDiscount = discount > qty * rate;
                  return (
                    <TR key={line.key}>
                      <TD className="pt-4 text-small text-muted">{idx + 1}</TD>
                      <TD>
                        <Input
                          list="product-list"
                          value={line.label}
                          onChange={(e) => pickProduct(line.key, e.target.value)}
                          placeholder="Search machine or spare part..."
                          autoComplete="off"
                          aria-label={`Item ${idx + 1} product`}
                        />
                        {product ? (
                          <p className="mt-1 text-label text-muted">
                            HSN {product.hsn || "-"}
                            {!product.serialized && ` | ${product.stock_qty} in stock`}
                          </p>
                        ) : line.label ? (
                          <p className="mt-1 text-label text-warning-ink">Pick an item from the list</p>
                        ) : null}
                        {overStock && product && <p className="mt-0.5 text-label text-danger-ink">Only {product.stock_qty} in stock</p>}
                        {overDiscount && <p className="mt-0.5 text-label text-danger-ink">Discount exceeds the line amount</p>}
                      </TD>
                      <TD>
                        {product?.serialized ? (
                          <Select
                            value={line.unitId ?? ""}
                            onChange={(e) => patch(line.key, { unitId: e.target.value ? Number(e.target.value) : null })}
                            aria-label={`Item ${idx + 1} machine unit`}
                            invalid={!line.unitId}
                          >
                            <option value="">{productUnits.length ? "Select a unit..." : "No units in stock"}</option>
                            {productUnits.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.chassis_no}
                                {u.engine_no ? ` / ${u.engine_no}` : ""}
                                {u.status === "reserved" ? " (reserved)" : ""}
                              </option>
                            ))}
                          </Select>
                        ) : (
                          <p className="py-2 text-body text-faint">{product ? "Not serialized" : "-"}</p>
                        )}
                      </TD>
                      <TD numeric>
                        <Input
                          inputMode="numeric"
                          value={product?.serialized ? "1" : line.qty}
                          disabled={Boolean(product?.serialized)}
                          invalid={Boolean(overStock)}
                          inputClassName="text-right tabular-nums"
                          onChange={(e) => patch(line.key, { qty: e.target.value.replace(/[^\d]/g, "") })}
                          aria-label={`Item ${idx + 1} quantity`}
                        />
                      </TD>
                      <TD numeric>
                        <Input
                          inputMode="decimal"
                          prefix="₹"
                          value={line.rate}
                          inputClassName="w-20 text-right tabular-nums"
                          onChange={(e) => patch(line.key, { rate: e.target.value })}
                          aria-label={`Item ${idx + 1} rate`}
                        />
                      </TD>
                      <TD numeric>
                        <Input
                          inputMode="decimal"
                          prefix="₹"
                          value={line.discount}
                          invalid={overDiscount}
                          inputClassName="w-20 text-right tabular-nums"
                          onChange={(e) => patch(line.key, { discount: e.target.value })}
                          placeholder="0"
                          aria-label={`Item ${idx + 1} discount`}
                        />
                      </TD>
                      <TD numeric className="pt-2.5">
                        {product ? (
                          <>
                            <p className="text-body text-ink">{product.gst_rate}%</p>
                            <p className="text-label text-muted" title={inter ? "IGST" : "CGST + SGST"}>
                              {formatINR(t.cgst + t.sgst + t.igst)}
                            </p>
                          </>
                        ) : (
                          <span className="text-faint">-</span>
                        )}
                      </TD>
                      <TD numeric className="pt-2.5">
                        <p className="text-body font-semibold text-ink">{formatINR(t.total)}</p>
                        {product && <p className="text-label text-muted">{formatINR(t.taxable)} taxable</p>}
                      </TD>
                      <TD className="pt-1.5">
                        {lines.length > 1 && (
                          <Button
                            variant="ghost"
                            size="sm"
                            iconOnly
                            onClick={() => setLines((ls) => ls.filter((l) => l.key !== line.key))}
                            aria-label={`Remove item ${idx + 1}`}
                          >
                            <Trash2 size={16} />
                          </Button>
                        )}
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
            {fe?.lines && <p className="border-t border-line-soft px-5 py-3 text-label text-danger-ink">{fe.lines}</p>}
          </Card>

          {mode === "quotation" && (
            <Card title="Terms">
              <p className="text-body text-muted">
                Prices exclude GST, which is added at the rates shown. Machines are quoted for the selected chassis only and are not reserved until the
                quotation is converted to a confirmed sales order.
              </p>
            </Card>
          )}
      </div>

      <div className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface/95 px-4 py-3 shadow-lg backdrop-blur">
        <p className="hidden text-body text-muted sm:block">
          Total <span className="ml-1 font-semibold tabular-nums text-ink">{formatINR(totals.total)}</span>
          {!canSubmit && <span className="ml-3 text-small">{customerId ? "Complete every item to continue." : "Choose a customer and add an item."}</span>}
        </p>
        <div className="ml-auto flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={() => router.back()}>
            Cancel
          </Button>
          {mode === "quotation" ? (
            <>
              <Button type="submit" name="status" value="draft" variant="secondary" loading={pending} disabled={!canSubmit}>
                {pending ? "Saving..." : "Save as draft"}
              </Button>
              <Button type="submit" name="status" value="sent" loading={pending} disabled={!canSubmit}>
                {pending ? "Saving..." : "Save and mark sent"}
              </Button>
            </>
          ) : (
            <Button type="submit" loading={pending} disabled={!canSubmit}>
              {pending ? "Creating invoice..." : "Create invoice"}
            </Button>
          )}
        </div>
      </div>
    </form>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between text-muted">
      <dt>{label}</dt>
      <dd className="font-medium text-ink">{value}</dd>
    </div>
  );
}
