import { notFound } from "next/navigation";
import { Badge, ButtonLink, Card, CardBody, CardHeader, PageHeader, StatCard } from "@/components/ui";
import { StockBadge } from "@/components/inventory/StockBadge";
import { ProductEditor } from "@/components/products/ProductEditor";
import { UnitsManager } from "@/components/products/UnitsManager";
import { requirePerm } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { formatINR, formatNumber } from "@/lib/money";
import { can } from "@/lib/permissions";
import { getProduct, listCategories, listSupplierOptions, listUnits } from "@/lib/products";

export const metadata = { title: "Product" };

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-stone-500">{label}</dt>
      <dd className="mt-0.5 text-sm text-stone-900">{children || "-"}</dd>
    </div>
  );
}

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePerm("catalog.view");
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const db = getDb();
  const p = getProduct(db, id);
  if (!p) notFound();
  const canEdit = can(user.role, "catalog.edit");
  const units = p.serialized ? listUnits(db, id, canEdit) : [];
  const inStockUnits = units.filter((u) => u.status === "in_stock").length;
  const margin = p.base_price - p.purchase_price;

  return (
    <>
      <PageHeader
        title={p.name}
        description={`${p.sku} - ${p.category}`}
        actions={
          <>
            <ButtonLink href={`/inventory/stock/${p.id}`} variant="secondary">Stock ledger</ButtonLink>
            {canEdit && <ProductEditor product={p} categories={listCategories(db)} suppliers={listSupplierOptions(db)} />}
            <ButtonLink href="/products" variant="ghost">Back to products</ButtonLink>
          </>
        }
      />

      <div className={`mb-5 grid grid-cols-2 gap-4 ${canEdit ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
        <StatCard label="Current stock" value={formatNumber(p.stock_qty)} hint={p.serialized ? `${inStockUnits} unit(s) available to sell` : undefined} />
        <StatCard label="Selling price" value={formatINR(p.base_price)} hint={`+ ${p.gst_rate}% GST`} />
        {canEdit && <StatCard label="Purchase price" value={formatINR(p.purchase_price)} hint={`Margin ${formatINR(margin)} per unit`} />}
        <StatCard label="Stock level" value={<StockBadge product={p} />} hint={`Reorder at ${p.reorder_level}, critical at ${p.safety_stock}`} />
      </div>

      <div className="space-y-6">
        <Card>
          <CardHeader
            title="Details"
            actions={!p.active && <Badge tone="red">Inactive</Badge>}
          />
          <CardBody>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-4">
              <Detail label="Brand">{p.brand}</Detail>
              <Detail label="Model">{p.model}</Detail>
              <Detail label="Horsepower">{p.hp ? `${p.hp} HP` : null}</Detail>
              <Detail label="Capacity / size">{p.capacity}</Detail>
              <Detail label="Category">{p.category}</Detail>
              <Detail label="HSN code">{p.hsn}</Detail>
              <Detail label="GST rate">{p.gst_rate}%</Detail>
              <Detail label="Warranty">{p.warranty_months ? `${p.warranty_months} months` : "No warranty"}</Detail>
              <Detail label="Supplier">{p.supplier}</Detail>
              <Detail label="Supplier lead time">{`${p.lead_time_days} days`}</Detail>
              <Detail label="Reorder level">{formatNumber(p.reorder_level)}</Detail>
              <Detail label="Safety stock">{formatNumber(p.safety_stock)}</Detail>
              <Detail label="Tracking">{p.serialized ? "Serialized (chassis and engine no.)" : "By quantity"}</Detail>
              <Detail label="Opening stock">{formatNumber(p.opening_stock)}</Detail>
            </dl>
          </CardBody>
        </Card>

        {p.serialized ? (
          <UnitsManager productId={p.id} units={units} canEdit={canEdit} showCost={canEdit} warrantyMonths={p.warranty_months} />
        ) : null}
      </div>
    </>
  );
}
