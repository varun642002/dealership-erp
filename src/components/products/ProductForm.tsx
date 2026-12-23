"use client";

import { useRouter } from "next/navigation";
import { Button, ButtonLink, Card, FormField, Input, Select } from "@/components/ui";
import { createProductAction, updateProductAction } from "@/app/(app)/products/actions";
import { ActionForm } from "@/components/inventory/ActionForm";
import { FormActions } from "@/components/inventory/FormActions";
import { FormError } from "@/components/inventory/FormMessage";

export type CategoryOption = { id: number; name: string; kind: "machine" | "part" };
export type SupplierChoice = { id: number; name: string };

export type ProductFormValues = {
  id: number;
  sku: string;
  name: string;
  category_id: number;
  brand: string | null;
  model: string | null;
  hp: number | null;
  capacity: string | null;
  base_price: number;
  purchase_price: number;
  gst_rate: number;
  hsn: string | null;
  serialized: number;
  warranty_months: number;
  supplier_id: number | null;
  reorder_level: number;
  safety_stock: number;
  lead_time_days: number;
  active: number;
};

const rupees = (paise: number) => String(paise / 100);

function Section({ title, description, card, children }: { title: string; description: string; card: boolean; children: React.ReactNode }) {
  const grid = <div className="grid gap-4 sm:grid-cols-2">{children}</div>;
  if (card) {
    return (
      <Card title={title} description={description}>
        {grid}
      </Card>
    );
  }
  return (
    <fieldset className="space-y-3">
      <legend className="text-section text-ink">{title}</legend>
      {grid}
    </fieldset>
  );
}

export function ProductForm({
  product,
  categories,
  suppliers,
  onDone,
}: {
  product?: ProductFormValues;
  categories: CategoryOption[];
  suppliers: SupplierChoice[];
  onDone?: () => void;
}) {
  const router = useRouter();
  const editing = !!product;
  const machines = categories.filter((c) => c.kind === "machine");
  const parts = categories.filter((c) => c.kind === "part");
  const card = !onDone;

  return (
    <ActionForm
      action={editing ? updateProductAction : createProductAction}
      className={card ? "space-y-5" : "space-y-6"}
      onSuccess={(s) => {
        if (editing) onDone?.();
        else router.push(`/products/${(s.data as { id: number }).id}`);
      }}
    >
      {({ state, pending, fe }) => (
        <>
          {editing && <input type="hidden" name="id" value={product.id} />}
          <Section title="Identity" description="What the product is and who supplies it." card={card}>
            <FormField label="SKU / product code" htmlFor="p-sku" error={fe?.sku}>
              <Input id="p-sku" name="sku" required maxLength={40} defaultValue={product?.sku} invalid={!!fe?.sku} />
            </FormField>
            <FormField label="Product name" htmlFor="p-name" error={fe?.name}>
              <Input id="p-name" name="name" required maxLength={150} defaultValue={product?.name} invalid={!!fe?.name} />
            </FormField>
            <FormField label="Category" htmlFor="p-cat" error={fe?.categoryId}>
              <Select id="p-cat" name="categoryId" required defaultValue={product?.category_id ?? ""} invalid={!!fe?.categoryId}>
                <option value="" disabled>
                  Select a category
                </option>
                <optgroup label="Machinery">
                  {machines.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </optgroup>
                <optgroup label="Spare parts">
                  {parts.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </optgroup>
              </Select>
            </FormField>
            <FormField label="Supplier" htmlFor="p-sup" error={fe?.supplierId}>
              <Select id="p-sup" name="supplierId" defaultValue={product?.supplier_id ?? ""}>
                <option value="">No default supplier</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </Select>
            </FormField>
            <FormField label="Brand" htmlFor="p-brand" error={fe?.brand}>
              <Input id="p-brand" name="brand" maxLength={60} defaultValue={product?.brand ?? ""} />
            </FormField>
            <FormField label="Model" htmlFor="p-model" error={fe?.model}>
              <Input id="p-model" name="model" maxLength={60} defaultValue={product?.model ?? ""} />
            </FormField>
            <FormField label="Horsepower" htmlFor="p-hp" error={fe?.hp} hint="Tractors and tillers only.">
              <Input id="p-hp" name="hp" type="number" min={0} step="0.1" suffix="HP" defaultValue={product?.hp ?? ""} invalid={!!fe?.hp} />
            </FormField>
            <FormField label="Capacity / size" htmlFor="p-cap" error={fe?.capacity} hint="e.g. 47 HP, 6 ft, 400 L, 5 L can">
              <Input id="p-cap" name="capacity" maxLength={60} defaultValue={product?.capacity ?? ""} />
            </FormField>
          </Section>

          <Section title="Pricing and tax" description="Prices are entered without GST." card={card}>
            <FormField label="Purchase price" htmlFor="p-cost" error={fe?.purchasePrice} hint="Cost from the supplier, excluding GST. Hidden from sales staff.">
              <Input id="p-cost" name="purchasePrice" inputMode="decimal" prefix="₹" required defaultValue={product ? rupees(product.purchase_price) : ""} invalid={!!fe?.purchasePrice} />
            </FormField>
            <FormField label="Selling price" htmlFor="p-price" error={fe?.basePrice} hint="List price excluding GST.">
              <Input id="p-price" name="basePrice" inputMode="decimal" prefix="₹" required defaultValue={product ? rupees(product.base_price) : ""} invalid={!!fe?.basePrice} />
            </FormField>
            <FormField label="GST rate" htmlFor="p-gst" error={fe?.gstRate}>
              <Input id="p-gst" name="gstRate" type="number" min={0} max={100} step="0.01" suffix="%" required defaultValue={product?.gst_rate ?? 18} invalid={!!fe?.gstRate} />
            </FormField>
            <FormField label="HSN code" htmlFor="p-hsn" error={fe?.hsn}>
              <Input id="p-hsn" name="hsn" maxLength={12} defaultValue={product?.hsn ?? ""} />
            </FormField>
            <FormField label="Warranty" htmlFor="p-war" error={fe?.warrantyMonths}>
              <Input id="p-war" name="warrantyMonths" type="number" min={0} step={1} suffix="months" required defaultValue={product?.warranty_months ?? 0} invalid={!!fe?.warrantyMonths} />
            </FormField>
          </Section>

          <Section title="Stock control" description="Thresholds that drive low-stock alerts and reorders." card={card}>
            <FormField label="Reorder level" htmlFor="p-reorder" error={fe?.reorderLevel} hint="Flag as low stock at or below this quantity.">
              <Input id="p-reorder" name="reorderLevel" type="number" min={0} step={1} suffix="units" required defaultValue={product?.reorder_level ?? 0} invalid={!!fe?.reorderLevel} />
            </FormField>
            <FormField label="Safety stock" htmlFor="p-safety" error={fe?.safetyStock} hint="Critical at or below this quantity.">
              <Input id="p-safety" name="safetyStock" type="number" min={0} step={1} suffix="units" required defaultValue={product?.safety_stock ?? 0} invalid={!!fe?.safetyStock} />
            </FormField>
            <FormField label="Supplier lead time" htmlFor="p-lead" error={fe?.leadTimeDays}>
              <Input id="p-lead" name="leadTimeDays" type="number" min={0} step={1} suffix="days" required defaultValue={product?.lead_time_days ?? 14} invalid={!!fe?.leadTimeDays} />
            </FormField>
            {editing ? (
              <div className="space-y-2.5 self-end pb-1">
                <p className="text-small text-muted">
                  {product.serialized ? "Serialized machine: stock follows the registered units." : "Quantity-tracked item: change stock from Inventory > Adjustments."}
                </p>
                <label className="flex items-center gap-2 text-body text-ink">
                  <input type="checkbox" name="active" defaultChecked={!!product.active} className="size-4 rounded border-line-strong accent-brand-600" />
                  Active (available for quotations and invoices)
                </label>
              </div>
            ) : (
              <>
                <FormField label="Opening stock" htmlFor="p-open" error={fe?.openingStock} hint="Ignored for serialized machines, which are counted by adding units.">
                  <Input id="p-open" name="openingStock" type="number" min={0} step={1} suffix="units" defaultValue={0} invalid={!!fe?.openingStock} />
                </FormField>
                <label className="flex items-center gap-2 text-body text-ink sm:col-span-2">
                  <input type="checkbox" name="serialized" className="size-4 rounded border-line-strong accent-brand-600" />
                  Serialized machine (each unit has its own chassis and engine number)
                </label>
              </>
            )}
          </Section>

          <FormError state={state} />
          <FormActions variant={card ? "page" : "modal"}>
            {onDone ? (
              <Button variant="secondary" onClick={onDone}>
                Cancel
              </Button>
            ) : (
              <ButtonLink href="/products" variant="secondary">
                Cancel
              </ButtonLink>
            )}
            <Button type="submit" loading={pending}>
              {pending ? "Saving..." : editing ? "Save changes" : "Create product"}
            </Button>
          </FormActions>
        </>
      )}
    </ActionForm>
  );
}
