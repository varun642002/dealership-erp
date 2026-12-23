"use client";

import { Button, FormField, Input, Select } from "@/components/ui";
import { adjustStockAction, recordReturnAction, transferStockAction } from "@/app/(app)/inventory/actions";
import { ActionForm } from "./ActionForm";
import { FormActions } from "./FormActions";
import { FormError, FormSuccess } from "./FormMessage";

export type ProductChoice = { id: number; sku: string; name: string; stock_qty: number };

function ProductSelect({ products, id, error, defaultValue }: { products: ProductChoice[]; id: string; error?: string; defaultValue?: number }) {
  return (
    <FormField label="Product" htmlFor={id} error={error}>
      <Select id={id} name="productId" required defaultValue={defaultValue ?? ""} invalid={!!error}>
        <option value="" disabled>
          Select a product
        </option>
        {products.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name} ({p.sku}) - {p.stock_qty} in stock
          </option>
        ))}
      </Select>
    </FormField>
  );
}

export function AdjustmentForm({ products, defaultProductId }: { products: ProductChoice[]; defaultProductId?: number }) {
  return (
    <ActionForm action={adjustStockAction} resetOnSuccess className="space-y-4">
      {({ state, pending, fe }) => (
        <>
          <ProductSelect products={products} id="adj-product" error={fe?.productId} defaultValue={defaultProductId} />
          <div className="grid gap-4">
            <FormField label="Adjustment" htmlFor="adj-dir" error={fe?.direction}>
              <Select id="adj-dir" name="direction" defaultValue="decrease">
                <option value="decrease">Decrease stock (loss, damage, count shortage)</option>
                <option value="increase">Increase stock (count surplus, found)</option>
              </Select>
            </FormField>
            <FormField label="Quantity" htmlFor="adj-qty" error={fe?.qty}>
              <Input id="adj-qty" name="qty" type="number" min={1} step={1} required suffix="units" invalid={!!fe?.qty} />
            </FormField>
          </div>
          <FormField label="Reason" htmlFor="adj-reason" error={fe?.reason} hint="Recorded in the stock ledger and audit log.">
            <Input id="adj-reason" name="reason" required maxLength={200} placeholder="e.g. Physical count 12 Jan: 2 filters damaged" invalid={!!fe?.reason} />
          </FormField>
          <FormError state={state} />
          <FormSuccess state={state}>Stock adjusted.</FormSuccess>
          <FormActions>
            <Button type="submit" loading={pending}>
              {pending ? "Saving..." : "Record adjustment"}
            </Button>
          </FormActions>
        </>
      )}
    </ActionForm>
  );
}

export function TransferForm({ products, locations }: { products: ProductChoice[]; locations: string[] }) {
  return (
    <ActionForm action={transferStockAction} resetOnSuccess className="space-y-4">
      {({ state, pending, fe }) => (
        <>
          <ProductSelect products={products} id="trf-product" error={fe?.productId} />
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="From" htmlFor="trf-from" error={fe?.fromLocation}>
              <Select id="trf-from" name="fromLocation" defaultValue={locations[0]} invalid={!!fe?.fromLocation}>
                {locations.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </Select>
            </FormField>
            <FormField label="To" htmlFor="trf-to" error={fe?.toLocation}>
              <Select id="trf-to" name="toLocation" defaultValue={locations[1]} invalid={!!fe?.toLocation}>
                {locations.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </Select>
            </FormField>
            <FormField label="Quantity" htmlFor="trf-qty" error={fe?.qty}>
              <Input id="trf-qty" name="qty" type="number" min={1} step={1} required suffix="units" invalid={!!fe?.qty} />
            </FormField>
          </div>
          <FormError state={state} />
          <FormSuccess state={state}>Transfer recorded.</FormSuccess>
          <FormActions>
            <Button type="submit" loading={pending}>
              {pending ? "Saving..." : "Record transfer"}
            </Button>
          </FormActions>
        </>
      )}
    </ActionForm>
  );
}

export function ReturnLineForm({
  invoiceId,
  productId,
  machineUnitId,
  max,
}: {
  invoiceId: number;
  productId: number;
  machineUnitId: number | null;
  max: number;
}) {
  const fixedQty = machineUnitId !== null;
  return (
    <ActionForm action={recordReturnAction} resetOnSuccess className="flex flex-wrap items-start gap-2">
      {({ state, pending, fe }) => (
        <>
          <input type="hidden" name="invoiceId" value={invoiceId} />
          <input type="hidden" name="productId" value={productId} />
          {machineUnitId !== null && <input type="hidden" name="machineUnitId" value={machineUnitId} />}
          <div className="w-20">
            <Input
              name="qty"
              type="number"
              min={1}
              max={max}
              step={1}
              defaultValue={1}
              readOnly={fixedQty}
              required
              aria-label="Return quantity"
              invalid={!!fe?.qty}
            />
          </div>
          <div className="min-w-48 flex-1">
            <Input name="reason" required maxLength={200} placeholder="Reason for return" aria-label="Reason" invalid={!!fe?.reason} />
          </div>
          <Button type="submit" size="md" loading={pending}>
            {pending ? "Saving..." : "Return to stock"}
          </Button>
          <div className="basis-full">
            <FormError state={state} />
            <FormSuccess state={state}>Return recorded and stock restored.</FormSuccess>
          </div>
        </>
      )}
    </ActionForm>
  );
}
