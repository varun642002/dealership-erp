import Link from "next/link";
import { notFound } from "next/navigation";
import { AddSupplierProduct, RemoveSupplierProduct } from "@/components/procurement/SupplierProducts";
import { PoStatusBadge } from "@/components/procurement/shared";
import { Badge, ButtonLink, Card, CardHeader, EmptyRow, PageHeader, StatCard, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { requirePerm } from "@/lib/auth";
import { all, getDb } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { can } from "@/lib/permissions";
import { getSupplierDetail } from "@/lib/procurement";

export const metadata = { title: "Supplier" };

export default async function SupplierDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePerm("suppliers.manage");
  const { id } = await params;
  const db = getDb();
  const detail = /^\d+$/.test(id) ? getSupplierDetail(db, Number(id)) : null;
  if (!detail) notFound();
  const { supplier, products, orders, totals } = detail;
  const linked = new Set(products.map((p) => p.id));
  const options = all<{ id: number; sku: string; name: string }>(db, "SELECT id, sku, name FROM products WHERE active = 1 ORDER BY name")
    .filter((p) => !linked.has(p.id))
    .map((p) => ({ id: p.id, label: `${p.sku} - ${p.name}` }));
  const canOrder = can(user.role, "purchases.manage");

  return (
    <>
      <PageHeader
        title={supplier.name}
        description={[supplier.gstin && `GSTIN ${supplier.gstin}`, supplier.phone, supplier.state].filter(Boolean).join("  |  ") || "No contact details recorded"}
        actions={
          <>
            <ButtonLink href="/procurement/suppliers" variant="secondary">
              All suppliers
            </ButtonLink>
            <ButtonLink href={`/procurement/suppliers/${supplier.id}/edit`} variant="secondary">
              Edit
            </ButtonLink>
            {canOrder && <ButtonLink href={`/procurement/orders/new?supplier=${supplier.id}`}>New purchase order</ButtonLink>}
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Billed (received)" value={formatINR(totals.billed)} />
        <StatCard label="Paid" value={formatINR(totals.paid)} />
        <StatCard label="Outstanding payable" value={<span className={totals.outstanding > 0 ? "text-red-700" : ""}>{formatINR(totals.outstanding)}</span>} />
        <StatCard label="On order (not received)" value={formatINR(totals.committed)} />
      </div>

      <div className="grid gap-6 xl:grid-cols-5">
        <Card className="xl:col-span-2">
          <CardHeader title={`Products supplied (${products.length})`} />
          <Table>
            <THead>
              <TR>
                <TH>Product</TH>
                <TH className="text-right">Stock</TH>
                <TH className="text-right">Cost</TH>
                <TH />
              </TR>
            </THead>
            <TBody>
              {products.length === 0 && <EmptyRow cols={4}>No products linked yet.</EmptyRow>}
              {products.map((p) => (
                <TR key={p.id}>
                  <TD>
                    <div className="font-medium text-stone-900">{p.name}</div>
                    <div className="text-xs text-stone-500">
                      {p.sku} {p.primary ? <Badge tone="green" className="ml-1">Primary</Badge> : null}
                    </div>
                  </TD>
                  <TD className="text-right">{p.stock_qty}</TD>
                  <TD className="text-right">{formatINR(p.purchase_price)}</TD>
                  <TD className="text-right">
                    <RemoveSupplierProduct supplierId={supplier.id} productId={p.id} name={p.name} />
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
          <AddSupplierProduct supplierId={supplier.id} options={options} />
        </Card>

        <Card className="xl:col-span-3">
          <CardHeader title={`Purchase history (${orders.length})`} />
          <Table>
            <THead>
              <TR>
                <TH>PO</TH>
                <TH>Date</TH>
                <TH>Status</TH>
                <TH className="text-right">Total</TH>
                <TH className="text-right">Paid</TH>
              </TR>
            </THead>
            <TBody>
              {orders.length === 0 && <EmptyRow cols={5}>No purchase orders for this supplier.</EmptyRow>}
              {orders.map((o) => (
                <TR key={o.id}>
                  <TD>
                    <Link href={`/procurement/orders/${o.id}`} className="font-medium text-brand-700 hover:underline">
                      {o.no}
                    </Link>
                  </TD>
                  <TD>{formatDate(o.date)}</TD>
                  <TD>
                    <PoStatusBadge status={o.status} />
                  </TD>
                  <TD className="text-right">{formatINR(o.total)}</TD>
                  <TD className="text-right">{formatINR(o.paid)}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      </div>
    </>
  );
}
