import Link from "next/link";
import { Badge, ButtonLink, Card, EmptyRow, PageHeader, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { InventoryTabs } from "@/components/inventory/InventoryTabs";
import { StockBadge } from "@/components/inventory/StockBadge";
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
        description={
          rows.length
            ? `${rows.length} item${rows.length === 1 ? "" : "s"} at or below reorder level, ${critical} critical (at or below safety stock).`
            : "Every active product is above its reorder level."
        }
      />
      <InventoryTabs role={user.role} active="low-stock" />
      <Card>
        <Table>
          <THead>
            <tr>
              <TH>Product</TH>
              <TH>Category</TH>
              <TH className="text-right">In stock</TH>
              <TH className="text-right">Reorder level</TH>
              <TH className="text-right">Safety stock</TH>
              <TH className="text-right">Lead time</TH>
              <TH>Supplier</TH>
              <TH>Status</TH>
              {canOrder && <TH />}
            </tr>
          </THead>
          <TBody>
            {rows.length === 0 && <EmptyRow cols={canOrder ? 9 : 8}>No low-stock items. Nothing to reorder right now.</EmptyRow>}
            {rows.map((r) => (
              <TR key={r.id}>
                <TD>
                  <Link href={`/inventory/stock/${r.id}`} className="font-medium text-stone-900 hover:text-brand-700">
                    {r.name}
                  </Link>
                  <div className="text-xs text-stone-500">{r.sku}</div>
                </TD>
                <TD>
                  <Badge tone={r.kind === "machine" ? "earth" : "blue"}>{r.category}</Badge>
                </TD>
                <TD className="text-right font-semibold tabular-nums">{formatNumber(r.stock_qty)}</TD>
                <TD className="text-right tabular-nums">{formatNumber(r.reorder_level)}</TD>
                <TD className="text-right tabular-nums">{formatNumber(r.safety_stock)}</TD>
                <TD className="text-right tabular-nums">{r.lead_time_days} d</TD>
                <TD className="text-stone-600">{r.supplier ?? "-"}</TD>
                <TD>
                  <StockBadge product={r} />
                </TD>
                {canOrder && (
                  <TD className="text-right">
                    <ButtonLink href={`/procurement/orders/new?product=${r.id}`} size="sm" variant="secondary">
                      Create PO
                    </ButtonLink>
                  </TD>
                )}
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>
    </>
  );
}
