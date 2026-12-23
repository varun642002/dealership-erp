"use client";

import { useActionState, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { Button, ButtonLink, Card, CardBody, CardHeader, FormField, Input, Select } from "@/components/ui";
import { createPurchaseOrder } from "@/app/(app)/procurement/actions";
import { formatINR, toPaise } from "@/lib/money";
import { FormError, useOnSuccess, type ActionState } from "./shared";

export type PoProduct = {
  id: number;
  sku: string;
  name: string;
  /** primary supplier id */
  supplierId: number | null;
  /** every supplier that provides it (primary + supplier_products) */
  supplierIds: number[];
  /** paise */
  purchasePrice: number;
  serialized: boolean;
  stock: number;
};

type Line = { uid: number; productId: string; qty: string; unitCost: string; costTouched: boolean };

export type PoFormInitial = {
  supplierId: number | null;
  source: "manual" | "reorder_recommendation";
  lines: { productId: number; qty: number; unitCost: number }[];
};

const rupees = (paise: number) => (paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2));
const lineQty = (q: string) => (Number(q) > 0 ? Math.floor(Number(q)) : 0);

export function PoForm({
  suppliers,
  products,
  initial,
}: {
  suppliers: { id: number; name: string }[];
  products: PoProduct[];
  initial: PoFormInitial;
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState<ActionState, FormData>(createPurchaseOrder, null);
  useOnSuccess(state, () => {
    const id = (state?.data as { id: number } | undefined)?.id;
    router.push(id ? `/procurement/orders/${id}` : "/procurement/orders");
  });

  const [supplierId, setSupplierId] = useState(initial.supplierId ? String(initial.supplierId) : "");
  const [counter, setCounter] = useState(initial.lines.length || 1);
  const [lines, setLines] = useState<Line[]>(() =>
    initial.lines.length
      ? initial.lines.map((l, i) => ({ uid: i + 1, productId: String(l.productId), qty: String(l.qty), unitCost: rupees(l.unitCost), costTouched: true }))
      : [{ uid: 1, productId: "", qty: "1", unitCost: "", costTouched: false }],
  );
  const byId = useMemo(() => new Map(products.map((p) => [String(p.id), p])), [products]);
  const supplierName = (id: number) => suppliers.find((s) => s.id === id)?.name ?? "";

  const patch = (uid: number, p: Partial<Line>) => setLines((ls) => ls.map((l) => (l.uid === uid ? { ...l, ...p } : l)));

  const addLine = () => {
    setLines((ls) => [...ls, { uid: counter + 1, productId: "", qty: "1", unitCost: "", costTouched: false }]);
    setCounter((c) => c + 1);
  };

  const onProduct = (uid: number, productId: string) => {
    const p = byId.get(productId);
    setLines((ls) => ls.map((l) => (l.uid === uid ? { ...l, productId, unitCost: l.costTouched || !p ? l.unitCost : rupees(p.purchasePrice) } : l)));
    if (p && !supplierId && p.supplierId) setSupplierId(String(p.supplierId));
  };

  const total = lines.reduce((s, l) => s + lineQty(l.qty) * toPaise(l.unitCost || 0), 0);
  const linesJson = JSON.stringify(
    lines.filter((l) => l.productId).map((l) => ({ productId: Number(l.productId), qty: Number(l.qty), unitCost: l.unitCost || "0" })),
  );
  const fe = state?.fieldErrors;
  const supplierNum = Number(supplierId) || 0;
  const mismatch = lines.some((l) => {
    const p = byId.get(l.productId);
    return p && supplierNum && !p.supplierIds.includes(supplierNum);
  });
  const own = products.filter((x) => supplierNum && x.supplierIds.includes(supplierNum));
  const other = products.filter((x) => !supplierNum || !x.supplierIds.includes(supplierNum));

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="source" value={initial.source} />
      <input type="hidden" name="lines" value={linesJson} />
      <Card>
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <FormField label="Supplier" htmlFor="po-supplier" error={fe?.supplierId}>
            <Select id="po-supplier" name="supplierId" value={supplierId} onChange={(e) => setSupplierId(e.target.value)} required invalid={!!fe?.supplierId}>
              <option value="" disabled>
                Select a supplier
              </option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Expected delivery" htmlFor="po-expected" error={fe?.expectedDate} hint="Leave blank to use the longest product lead time">
            <Input id="po-expected" name="expectedDate" type="date" />
          </FormField>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Items"
          actions={
            <Button variant="secondary" size="sm" onClick={addLine}>
              <Plus size={14} /> Add item
            </Button>
          }
        />
        <CardBody className="space-y-3">
          {lines.map((l) => {
            const p = byId.get(l.productId);
            const lineTotal = lineQty(l.qty) * toPaise(l.unitCost || 0);
            return (
              <div key={l.uid} className="grid gap-3 rounded-lg border border-stone-200 p-3 sm:grid-cols-12 sm:items-end">
                <div className="sm:col-span-5">
                  <FormField label="Product" htmlFor={`po-p-${l.uid}`}>
                    <Select id={`po-p-${l.uid}`} value={l.productId} onChange={(e) => onProduct(l.uid, e.target.value)}>
                      <option value="">Select a product</option>
                      {own.length > 0 && (
                        <optgroup label={`Supplied by ${supplierName(supplierNum)}`}>
                          {own.map((x) => (
                            <option key={x.id} value={x.id}>
                              {x.sku} - {x.name}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      <optgroup label={own.length ? "Other products" : "All products"}>
                        {other.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.sku} - {x.name}
                          </option>
                        ))}
                      </optgroup>
                    </Select>
                  </FormField>
                  {p && (
                    <p className="mt-1 text-xs text-stone-500">
                      In stock: {p.stock}
                      {p.serialized ? " (serialized: chassis numbers are captured at receipt)" : ""}
                    </p>
                  )}
                </div>
                <div className="sm:col-span-2">
                  <FormField label="Quantity" htmlFor={`po-q-${l.uid}`}>
                    <Input id={`po-q-${l.uid}`} type="number" min={1} step={1} value={l.qty} onChange={(e) => patch(l.uid, { qty: e.target.value })} />
                  </FormField>
                </div>
                <div className="sm:col-span-2">
                  <FormField label="Unit cost (Rs.)" htmlFor={`po-c-${l.uid}`}>
                    <Input
                      id={`po-c-${l.uid}`}
                      type="number"
                      min={0}
                      step="0.01"
                      value={l.unitCost}
                      onChange={(e) => patch(l.uid, { unitCost: e.target.value, costTouched: true })}
                    />
                  </FormField>
                </div>
                <div className="flex items-center justify-between gap-2 sm:col-span-3">
                  <span className="text-sm font-medium text-stone-800">{formatINR(lineTotal)}</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label="Remove item"
                    disabled={lines.length === 1}
                    onClick={() => setLines((ls) => ls.filter((x) => x.uid !== l.uid))}
                  >
                    <Trash2 size={15} />
                  </Button>
                </div>
              </div>
            );
          })}
          {fe?.lines && (
            <p role="alert" className="text-xs text-red-600">
              {fe.lines}
            </p>
          )}
          {mismatch && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Some products are not listed as supplied by the selected supplier. You can still raise the order.
            </p>
          )}
          <div className="flex justify-end border-t border-stone-100 pt-3 text-sm">
            <span className="text-stone-500">Order total (excl. GST)&nbsp;</span>
            <span className="font-semibold text-stone-900">{formatINR(total)}</span>
          </div>
        </CardBody>
      </Card>

      <FormError state={state} />
      <div className="flex flex-wrap justify-end gap-2">
        <ButtonLink href="/procurement/orders" variant="secondary">
          Cancel
        </ButtonLink>
        <Button type="submit" name="intent" value="draft" variant="secondary" disabled={pending}>
          {pending ? "Saving..." : "Save as draft"}
        </Button>
        <Button type="submit" name="intent" value="ordered" disabled={pending}>
          {pending ? "Saving..." : "Save and mark ordered"}
        </Button>
      </div>
    </form>
  );
}
