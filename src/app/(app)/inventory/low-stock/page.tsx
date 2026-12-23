import Link from "next/link";
import { AlertTriangle, Boxes, CheckCircle2, ShoppingCart, TrendingDown } from "lucide-react";
import { Badge, ButtonLink, EmptyState, PageHeader, StatCard, Table, TableCard, TBody, TD, TH, THead, TR } from "@/components/ui";
import { InventoryTabs } from "@/components/inventory/InventoryTabs";
import { StockBadge } from "@/components/inventory/StockBadge";
import { StockBar } from "@/components/inventory/StockBar";
import { requirePerm } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getLowStock, getStockStatus } from "@/lib/inventory";
import { formatNumber } from "@/lib/money";
import { can } from "@/lib/permissions";

export const metadata = { title: "Low stock" };

export default async function LowStockPage() {
  const user = await requirePerm("catalog.view");
  const rows = getLowStock(getDb());
  const critical = rows.filter((r) => getStockStatus(r) === "critical").length;
  const canOrder = can(user.role, "purchases.manage");

  return (
    <>
      <PageHeader
        title="Inventory"
        icon={<Boxes />}
        tabs={<InventoryTabs role={user.role} active="low-stock" />}
        description={
          rows.length
            ? `${rows.length} item${rows.length === 1 ? "" : "s"} at or below reorder level, ${critical} critical (at or below safety stock).`
            : "Every active product is above its reorder level."
        }
      />

      {rows.length > 0 && (
        <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-3">
          <StatCard label="Needs reordering" value={formatNumber(rows.length)} icon={<TrendingDown />} iconTone="warning" hint="At or below reorder level" />
          <StatCard label="Critical" value={formatNumber(critical)} icon={<AlertTriangle />} iconTone="danger" hint="At or below safety stock" />
          <StatCard label="Low" value={formatNumber(rows.length - critical)} icon={<TrendingDown />} iconTone="warning" hint="Above safety stock" className="col-span-2 lg:col-span-1" />
        </div>
      )}

      <TableCard>
        {rows.length === 0 ? (
          <EmptyState
            icon={<CheckCircle2 />}
            title="Nothing to reorder right now"
            description="No active product is at or below its reorder level. Items will appear here as stock runs down."
            action={
              <ButtonLink href="/inventory/stock" variant="secondary" size="sm">
                View stock register
              </ButtonLink>
            }
          />
        ) : (
          <Table>
            <THead>
              <tr>
                <TH>Product</TH>
                <TH>Category</TH>
                <TH numeric>In stock</TH>
                <TH numeric>Reorder level</TH>
                <TH numeric>Safety stock</TH>
                <TH numeric>Lead time</TH>
                <TH>Supplier</TH>
                <TH>Status</TH>
                {canOrder && <TH />}
              </tr>
            </THead>
            <TBody>
              {rows.map((r) => (
                <TR key={r.id} className={getStockStatus(r) === "critical" ? "bg-danger-soft/40" : "bg-warning-soft/30"}>
                  <TD>
                    <Link href={`/inventory/stock/${r.id}`} className="font-medium text-ink hover:text-brand-700">
                      {r.name}
                    </Link>
                    <div className="text-small text-muted">{r.sku}</div>
                  </TD>
                  <TD>
                    <Badge tone={r.kind === "machine" ? "earth" : "info"} dot={false}>{r.category}</Badge>
                  </TD>
                  <TD numeric>
                    <StockBar product={r} />
                  </TD>
                  <TD numeric>{formatNumber(r.reorder_level)}</TD>
                  <TD numeric>{formatNumber(r.safety_stock)}</TD>
                  <TD numeric>{r.lead_time_days} d</TD>
                  <TD className="text-muted">{r.supplier ?? "-"}</TD>
                  <TD>
                    <StockBadge product={r} />
                  </TD>
                  {canOrder && (
                    <TD numeric>
                      <ButtonLink href={`/procurement/orders/new?product=${r.id}`} size="sm" variant="secondary">
                        <ShoppingCart size={14} /> Create PO
                      </ButtonLink>
                    </TD>
                  )}
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </TableCard>
    </>
  );
}
