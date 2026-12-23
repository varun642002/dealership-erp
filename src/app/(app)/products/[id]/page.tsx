import { notFound } from "next/navigation";
import { Badge, ButtonLink, Card, DescriptionList, PageHeader, Tabs } from "@/components/ui";
import { StockBadge } from "@/components/inventory/StockBadge";
import { StockBar } from "@/components/inventory/StockBar";
import { ProductEditor } from "@/components/products/ProductEditor";
import { ProductTile } from "@/components/products/ProductTile";
import { UnitsManager } from "@/components/products/UnitsManager";
import { requirePerm } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { formatINR, formatNumber } from "@/lib/money";
import { can } from "@/lib/permissions";
import { getProduct, listCategories, listSupplierOptions, listUnits } from "@/lib/products";

export const metadata = { title: "Product" };

function Fact({ label, children, hint }: { label: string; children: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <div className="min-w-0 bg-surface px-4 py-3 sm:px-5">
      <p className="text-label text-muted">{label}</p>
      <p className="mt-1 text-kpi tnum text-ink">{children}</p>
      {hint && <p className="mt-1 text-small text-muted">{hint}</p>}
    </div>
  );
}

export default async function ProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requirePerm("catalog.view");
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const sp = await searchParams;
  const db = getDb();
  const p = getProduct(db, id);
  if (!p) notFound();
  const canEdit = can(user.role, "catalog.edit");
  const units = p.serialized ? listUnits(db, id, canEdit) : [];
  const inStockUnits = units.filter((u) => u.status === "in_stock").length;
  const margin = p.base_price - p.purchase_price;
  const marginPct = p.base_price > 0 ? (margin / p.base_price) * 100 : 0;
  const tabRaw = Array.isArray(sp.tab) ? sp.tab[0] : sp.tab;
  const tab = tabRaw === "units" && p.serialized ? "units" : "overview";
  const spec = [p.hp ? `${p.hp} HP` : null, p.capacity && p.capacity !== "-" ? p.capacity : null].filter((s, i, a): s is string => !!s && a.indexOf(s) === i);

  return (
    <>
      <PageHeader
        backHref="/products"
        backLabel="Products"
        title={p.name}
        description={`${p.sku} - ${p.category}`}
        badges={
          <>
            <StockBadge product={p} />
            {!p.active && <Badge tone="neutral">Inactive</Badge>}
          </>
        }
        actions={
          <>
            <ButtonLink href={`/inventory/stock/${p.id}`} variant="secondary">Stock ledger</ButtonLink>
            {canEdit && <ProductEditor product={p} categories={listCategories(db)} suppliers={listSupplierOptions(db)} />}
          </>
        }
      />

      <Card className="mb-5">
        <div className="flex flex-col gap-4 p-4 sm:p-5">
          <div className="flex min-w-0 items-center gap-4">
            <ProductTile kind={p.kind} size="lg" />
            <div className="min-w-0">
              <div className="flex flex-wrap gap-1.5">
                <Badge tone={p.kind === "machine" ? "earth" : "info"} dot={false}>{p.kind === "machine" ? "Machinery" : "Spare part"}</Badge>
                {p.brand && <Badge tone="neutral" dot={false}>{p.brand}</Badge>}
                {p.model && <Badge tone="neutral" dot={false}>{p.model}</Badge>}
                {spec.map((s) => (
                  <Badge key={s} tone="neutral" dot={false}>{s}</Badge>
                ))}
              </div>
              <p className="mt-2 text-small text-muted">{p.serialized ? "Tracked by chassis and engine number" : "Tracked by quantity"}</p>
            </div>
          </div>
          <div className="grid flex-1 grid-cols-2 gap-px overflow-hidden rounded-xl border border-line-soft bg-line-soft lg:grid-cols-4">
            <Fact label="Selling price" hint={`+ ${p.gst_rate}% GST`}>{formatINR(p.base_price)}</Fact>
            {canEdit ? (
              <Fact label="Purchase price" hint={`Margin ${formatINR(margin)} (${marginPct.toFixed(1)}%) per unit`}>{formatINR(p.purchase_price)}</Fact>
            ) : (
              <Fact label="GST rate">{p.gst_rate}%</Fact>
            )}
            <Fact label="Current stock" hint={p.serialized ? `${inStockUnits} unit${inStockUnits === 1 ? "" : "s"} available to sell` : undefined}>
              {formatNumber(p.stock_qty)}
            </Fact>
            <Fact label="Stock level" hint={`Reorder at ${p.reorder_level}, critical at ${p.safety_stock}`}>
              <StockBadge product={p} />
            </Fact>
          </div>
        </div>
      </Card>

      <Tabs
        className="mb-5"
        label="Product sections"
        active={tab}
        items={[
          { label: "Overview", value: "overview", href: `/products/${p.id}` },
          ...(p.serialized ? [{ label: "Units", value: "units", href: `/products/${p.id}?tab=units`, count: units.length }] : []),
          { label: "Stock ledger", value: "ledger", href: `/inventory/stock/${p.id}` },
        ]}
      />

      {tab === "units" ? (
        <UnitsManager productId={p.id} units={units} canEdit={canEdit} showCost={canEdit} warrantyMonths={p.warranty_months} />
      ) : (
        <div className="grid gap-5 lg:grid-cols-3">
          <Card title="Product details" description="Identity, tax and supplier information." className="lg:col-span-2">
            <DescriptionList
              columns={2}
              items={[
                { label: "Brand", value: p.brand },
                { label: "Model", value: p.model },
                { label: "Horsepower", value: p.hp ? `${p.hp} HP` : null },
                { label: "Capacity / size", value: p.capacity },
                { label: "Category", value: p.category },
                { label: "HSN code", value: p.hsn },
                { label: "GST rate", value: `${p.gst_rate}%` },
                { label: "Warranty", value: p.warranty_months ? `${p.warranty_months} months` : "No warranty" },
                { label: "Supplier", value: p.supplier },
                { label: "Supplier lead time", value: `${p.lead_time_days} days` },
                { label: "Tracking", value: p.serialized ? "Serialized (chassis and engine no.)" : "By quantity" },
                { label: "Opening stock", value: formatNumber(p.opening_stock) },
              ]}
            />
          </Card>
          <Card title="Stock levels" description="Against the reorder and safety thresholds.">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-label text-muted">On hand</p>
                <p className="text-kpi tnum text-ink">{formatNumber(p.stock_qty)}</p>
              </div>
              <StockBadge product={p} />
            </div>
            <StockBar product={p} align="left" showQty={false} className="mt-3 w-full" />
            <DescriptionList
              columns={2}
              className="mt-5"
              items={[
                { label: "Reorder level", value: formatNumber(p.reorder_level) },
                { label: "Safety stock", value: formatNumber(p.safety_stock) },
              ]}
            />
            <ButtonLink href={`/inventory/stock/${p.id}`} variant="secondary" size="sm" className="mt-5">
              View stock ledger
            </ButtonLink>
          </Card>
        </div>
      )}
    </>
  );
}
