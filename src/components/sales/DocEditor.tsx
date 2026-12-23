"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { Button, Card, CardBody, CardHeader, FormField, Input, Select } from "@/components/ui";
import type { ActionResult } from "@/lib/action";
import { formatINR, toPaise } from "@/lib/money";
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
const SALE_LABEL: Record<string, string> = { cash: "Cash", credit: "Credit (pay later)", finance: "Finance / loan" };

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

      {state && !state.ok && state.error && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {state.error}
        </p>
      )}

      <Card>
        <CardHeader title="Customer & details" />
        <CardBody className="grid gap-4 md:grid-cols-3">
          <div className="md:col-span-2">
            <FormField
              label="Customer"
              htmlFor="d-customer"
              error={fe?.customerId}
              hint={customer ? `${customer.village ? customer.village + ", " : ""}${customer.state ?? "state not set"}` : "Type a name or phone number and pick from the list"}
            >
              <Input
                id="d-customer"
                list="customer-list"
                value={customerText}
                onChange={(e) => pickCustomer(e.target.value)}
                placeholder="Search customer..."
                autoComplete="off"
                disabled={Boolean(initial.orderId)}
              />
            </FormField>
            <datalist id="customer-list">
              {customers.map((c) => (
                <option key={c.id} value={customerLabels.get(c.id)} />
              ))}
            </datalist>
          </div>
          <FormField label={mode === "quotation" ? "Quotation date" : "Invoice date"} htmlFor="d-date" error={fe?.date}>
            <Input id="d-date" name="date" type="date" required defaultValue={initial.date} max={mode === "invoice" ? today : undefined} />
          </FormField>
          {mode === "quotation" && (
            <FormField label="Valid until" htmlFor="d-valid" error={fe?.validUntil}>
              <Input id="d-valid" name="validUntil" type="date" defaultValue={initial.validUntil ?? ""} />
            </FormField>
          )}
          {mode === "invoice" && (
            <FormField label="Sale type" htmlFor="d-stype" error={fe?.saleType}>
              <Select id="d-stype" name="saleType" value={saleType} onChange={(e) => setSaleType(e.target.value)}>
                {SALE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {SALE_LABEL[t]}
                  </option>
                ))}
              </Select>
            </FormField>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Items"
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
        />
        <CardBody className="space-y-3">
          <datalist id="product-list">
            {products.map((p) => (
              <option key={p.id} value={productLabel(p)} label={p.kind === "machine" ? "Machine" : "Spare part"} />
            ))}
          </datalist>
          {parsed.map(({ line, product, qty, rate, discount }, idx) => {
            const t = totals.lines[idx];
            const productUnits = product?.serialized ? units.filter((u) => u.product_id === product.id && (u.id === line.unitId || !usedUnits.has(u.id))) : [];
            const overStock = mode === "invoice" && product && !product.serialized && qty > product.stock_qty;
            return (
              <div key={line.key} className="rounded-lg border border-stone-200 p-3">
                <div className="grid grid-cols-2 gap-3 md:grid-cols-12">
                  <div className="col-span-2 md:col-span-5">
                    <label className="mb-1 block text-xs font-medium text-stone-600">Product / part</label>
                    <Input
                      list="product-list"
                      value={line.label}
                      onChange={(e) => pickProduct(line.key, e.target.value)}
                      placeholder="Search machine or spare part..."
                      autoComplete="off"
                      aria-label={`Item ${idx + 1} product`}
                    />
                    {product && (
                      <p className="mt-1 text-xs text-stone-500">
                        HSN {product.hsn || "-"} - GST {product.gst_rate}%{!product.serialized && ` - ${product.stock_qty} in stock`}
                      </p>
                    )}
                  </div>
                  <div className="col-span-2 md:col-span-3">
                    <label className="mb-1 block text-xs font-medium text-stone-600">Serial / chassis no.</label>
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
                      <p className="py-2 text-sm text-stone-400">{product ? "Not serialized" : "-"}</p>
                    )}
                  </div>
                  <div className="md:col-span-1">
                    <label className="mb-1 block text-xs font-medium text-stone-600">Qty</label>
                    <Input
                      inputMode="numeric"
                      value={product?.serialized ? "1" : line.qty}
                      disabled={Boolean(product?.serialized)}
                      invalid={Boolean(overStock)}
                      onChange={(e) => patch(line.key, { qty: e.target.value.replace(/[^\d]/g, "") })}
                      aria-label={`Item ${idx + 1} quantity`}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-stone-600">Rate (INR, excl. GST)</label>
                    <Input
                      inputMode="decimal"
                      value={line.rate}
                      onChange={(e) => patch(line.key, { rate: e.target.value })}
                      aria-label={`Item ${idx + 1} rate`}
                    />
                  </div>
                  <div className="md:col-span-1">
                    <label className="mb-1 block text-xs font-medium text-stone-600">Disc.</label>
                    <Input
                      inputMode="decimal"
                      value={line.discount}
                      onChange={(e) => patch(line.key, { discount: e.target.value })}
                      placeholder="0"
                      aria-label={`Item ${idx + 1} discount`}
                    />
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
                  <span>
                    {product ? (
                      <>
                        Taxable {formatINR(t.taxable)} -{" "}
                        {inter ? `IGST ${formatINR(t.igst)}` : `CGST ${formatINR(t.cgst)} + SGST ${formatINR(t.sgst)}`}
                        {discount > qty * rate && <span className="ml-2 text-red-600">Discount exceeds line amount</span>}
                        {overStock && <span className="ml-2 text-red-600">Only {product.stock_qty} in stock</span>}
                      </>
                    ) : (
                      "Pick a product to see tax"
                    )}
                  </span>
                  <span className="flex items-center gap-3">
                    <span className="text-sm font-semibold text-stone-900">{formatINR(t.total)}</span>
                    {lines.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setLines((ls) => ls.filter((l) => l.key !== line.key))}
                        className="rounded p-1 text-stone-400 hover:bg-red-50 hover:text-red-600"
                        aria-label={`Remove item ${idx + 1}`}
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </span>
                </div>
              </div>
            );
          })}
          {fe?.lines && <p className="text-xs text-red-600">{fe.lines}</p>}
        </CardBody>
      </Card>

      <div className="grid gap-5 lg:grid-cols-3">
        {mode === "invoice" ? (
          <Card className="lg:col-span-2">
            <CardHeader title="Finance & subsidy (optional)" />
            <CardBody className="grid gap-4 sm:grid-cols-2">
              {saleType === "finance" && (
                <>
                  <FormField label="Finance provider" htmlFor="d-fin" error={fe?.financeProvider}>
                    <Input id="d-fin" name="financeProvider" maxLength={100} placeholder="Bank / NBFC name" />
                  </FormField>
                  <FormField label="Loan amount (INR)" htmlFor="d-loan" error={fe?.loanAmount}>
                    <Input id="d-loan" name="loanAmount" inputMode="decimal" placeholder="0" />
                  </FormField>
                </>
              )}
              <FormField label="Subsidy scheme" htmlFor="d-sub" error={fe?.subsidyScheme}>
                <Input id="d-sub" name="subsidyScheme" maxLength={100} placeholder="e.g. SMAM" />
              </FormField>
              <FormField label="Subsidy amount (INR)" htmlFor="d-subamt" error={fe?.subsidyAmount}>
                <Input id="d-subamt" name="subsidyAmount" inputMode="decimal" placeholder="0" />
              </FormField>
            </CardBody>
          </Card>
        ) : (
          <Card className="lg:col-span-2">
            <CardHeader title="Terms" />
            <CardBody>
              <p className="text-sm text-stone-600">
                Prices exclude GST, which is added at the rates shown. Machines are quoted for the selected chassis only and are not reserved until the
                quotation is converted to a confirmed sales order.
              </p>
            </CardBody>
          </Card>
        )}
        <Card>
          <CardHeader title="Summary" />
          <CardBody className="space-y-2 text-sm">
            <Row label="Taxable value" value={formatINR(totals.taxable)} />
            {inter ? (
              <Row label="IGST" value={formatINR(totals.igst)} />
            ) : (
              <>
                <Row label="CGST" value={formatINR(totals.cgst)} />
                <Row label="SGST" value={formatINR(totals.sgst)} />
              </>
            )}
            <div className="flex items-center justify-between border-t border-stone-200 pt-2 text-base font-semibold text-stone-900">
              <span>Total</span>
              <span>{formatINR(totals.total)}</span>
            </div>
            <p className="text-xs text-stone-500">
              {customer
                ? inter
                  ? `Inter-state supply (${customer.state ?? "?"} to ${dealerState}): IGST applies.`
                  : `Intra-state supply (${dealerState}): CGST + SGST apply.`
                : "Select a customer to apply the right GST split."}
            </p>
          </CardBody>
        </Card>
      </div>

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={() => router.back()}>
          Cancel
        </Button>
        {mode === "quotation" ? (
          <>
            <Button type="submit" name="status" value="draft" variant="secondary" disabled={pending || !canSubmit}>
              {pending ? "Saving..." : "Save as draft"}
            </Button>
            <Button type="submit" name="status" value="sent" disabled={pending || !canSubmit}>
              {pending ? "Saving..." : "Save & mark sent"}
            </Button>
          </>
        ) : (
          <Button type="submit" disabled={pending || !canSubmit}>
            {pending ? "Creating invoice..." : "Create invoice"}
          </Button>
        )}
      </div>
    </form>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between text-stone-600">
      <span>{label}</span>
      <span className="font-medium text-stone-900">{value}</span>
    </div>
  );
}
