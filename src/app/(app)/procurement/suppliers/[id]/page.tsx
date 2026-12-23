import Link from "next/link";
import { AlertCircle, FileText, MapPin, Package, PackageCheck, Pencil, Phone, Plus, Receipt, ShoppingCart, Wallet } from "lucide-react";
import { notFound } from "next/navigation";
import { AddSupplierProduct, RemoveSupplierProduct } from "@/components/procurement/SupplierProducts";
import { RecordHeader, type RecordFact } from "@/components/procurement/RecordHeader";
import { PoStatusBadge } from "@/components/procurement/shared";
import { Badge, ButtonLink, Card, EmptyRow, StatCard, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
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
  const facts: RecordFact[] = [];
  if (supplier.gstin) facts.push({ icon: <FileText />, label: <span className="font-mono text-small">{supplier.gstin}</span> });
  if (supplier.phone) facts.push({ icon: <Phone />, label: supplier.phone });
  if (supplier.state) facts.push({ icon: <MapPin />, label: supplier.state });

  return (
    <>
      <RecordHeader
        backHref="/procurement/suppliers"
        backLabel="Suppliers"
        name={supplier.name}
        badges={totals.outstanding > 0 ? <Badge tone="danger">Payable {formatINR(totals.outstanding)}</Badge> : <Badge tone="success">Settled</Badge>}
        facts={facts.length > 0 ? facts : [{ label: "No contact details recorded" }]}
        actions={
          <>
            <ButtonLink href={`/procurement/suppliers/${supplier.id}/edit`} variant="secondary">
              <Pencil size={15} /> Edit
            </ButtonLink>
            {canOrder && (
              <ButtonLink href={`/procurement/orders/new?supplier=${supplier.id}`}>
                <Plus size={16} /> New purchase order
              </ButtonLink>
            )}
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Billed (received)" value={formatINR(totals.billed)} icon={<Receipt />} iconTone="info" />
        <StatCard label="Paid" value={formatINR(totals.paid)} icon={<Wallet />} iconTone="success" />
        <StatCard
          label="Outstanding payable"
          value={<span className={totals.outstanding > 0 ? "text-danger-ink" : ""}>{formatINR(totals.outstanding)}</span>}
          icon={<AlertCircle />}
          iconTone={totals.outstanding > 0 ? "danger" : "neutral"}
        />
        <StatCard label="On order (not received)" value={formatINR(totals.committed)} icon={<PackageCheck />} iconTone="earth" />
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-5">
        <Card className="xl:col-span-2" title="Products supplied" description={`${products.length} linked`} padding="none">
          <Table>
            <THead>
              <TR>
                <TH>Product</TH>
                <TH numeric>Stock</TH>
                <TH numeric>Cost</TH>
                <TH className="w-10" />
              </TR>
            </THead>
            <TBody>
              {products.length === 0 && (
                <EmptyRow cols={4} icon={<Package />} title="No products linked yet">
                  Link the products this supplier provides so they appear first when raising a purchase order.
                </EmptyRow>
              )}
              {products.map((p) => (
                <TR key={p.id}>
                  <TD>
                    <div className="font-medium text-ink">{p.name}</div>
                    <div className="flex items-center gap-1.5 text-small text-muted">
                      <span className="font-mono">{p.sku}</span>
                      {p.primary ? <Badge tone="success" size="sm" dot={false}>Primary</Badge> : null}
                    </div>
                  </TD>
                  <TD numeric>{p.stock_qty}</TD>
                  <TD numeric>{formatINR(p.purchase_price)}</TD>
                  <TD align="right">
                    <RemoveSupplierProduct supplierId={supplier.id} productId={p.id} name={p.name} />
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
          <AddSupplierProduct supplierId={supplier.id} options={options} />
        </Card>

        <Card className="xl:col-span-3" title="Purchase history" description={`${orders.length} order${orders.length === 1 ? "" : "s"}`} padding="none">
          <Table>
            <THead>
              <TR>
                <TH>PO</TH>
                <TH>Date</TH>
                <TH>Status</TH>
                <TH numeric>Total</TH>
                <TH numeric>Paid</TH>
              </TR>
            </THead>
            <TBody>
              {orders.length === 0 && (
                <EmptyRow
                  cols={5}
                  icon={<ShoppingCart />}
                  title="No purchase orders yet"
                  action={
                    canOrder ? (
                      <ButtonLink href={`/procurement/orders/new?supplier=${supplier.id}`} size="sm">
                        New purchase order
                      </ButtonLink>
                    ) : undefined
                  }
                >
                  Orders raised with this supplier will be listed here.
                </EmptyRow>
              )}
              {orders.map((o) => (
                <TR key={o.id}>
                  <TD>
                    <Link href={`/procurement/orders/${o.id}`} className="font-medium text-brand-700 hover:underline">
                      {o.no}
                    </Link>
                  </TD>
                  <TD className="whitespace-nowrap">{formatDate(o.date)}</TD>
                  <TD>
                    <PoStatusBadge status={o.status} />
                  </TD>
                  <TD numeric>{formatINR(o.total)}</TD>
                  <TD numeric>{formatINR(o.paid)}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      </div>
    </>
  );
}
