import { AlertTriangle, Archive, Boxes, Hourglass } from "lucide-react";
import Link from "next/link";
import { StatusBadge, Card, CardHeader, EmptyRow, StatCard, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { compactINR } from "@/lib/dashboard/format";
import { yieldNow } from "@/lib/dashboard/queries";
import { getDb } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { getLowStock } from "@/lib/inventory/queries";
import { formatNumber } from "@/lib/money";
import { can, type Role } from "@/lib/permissions";
import { DEAD_DAYS, getStockFlow, SLOW_DAYS, stockTotals } from "@/lib/reports/inventory";
import { SectionTitle } from "./Section";

export async function InventorySection({ role }: { role: Role }) {
  await yieldNow();
  const db = getDb();
  const showCost = can(role, "catalog.edit");
  const totals = stockTotals(db);
  const low = getLowStock(db);
  const flow = getStockFlow(db);
  const deadValue = flow.dead.reduce((s, r) => s + r.stock * r.purchasePrice, 0);
  const slowValue = flow.slow.reduce((s, r) => s + r.stock * r.purchasePrice, 0);

  return (
    <section className="mb-12">
      <SectionTitle
        id="inventory"
        title="Inventory"
        description="Stock position and sales-based movement classes (fast, slow, dead)."
        action={
          can(role, "reports.stock") ? (
            <Link href="/reports/inventory" className="text-sm font-medium text-brand-700 hover:underline">
              Inventory report
            </Link>
          ) : undefined
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {showCost ? (
          <StatCard icon={<Boxes />} iconTone="info" label="Stock value (at cost)" value={compactINR(totals.costValue)} hint={`${formatNumber(totals.units)} units, ${totals.products} products`} />
        ) : (
          <StatCard icon={<Boxes />} iconTone="info" label="Units in stock" value={formatNumber(totals.units)} hint={`${totals.products} products`} />
        )}
        <StatCard icon={<AlertTriangle />} iconTone="warning" label="Low-stock items" value={low.length} hint="at or below reorder level" />
        <StatCard icon={<Hourglass />} iconTone="earth" label="Slow-moving" value={flow.slow.length} hint={showCost ? `${compactINR(slowValue)} tied up; no sale in ${SLOW_DAYS} days` : `no sale in ${SLOW_DAYS} days`} />
        <StatCard icon={<Archive />} iconTone="danger" label="Dead stock" value={flow.dead.length} hint={showCost ? `${compactINR(deadValue)} tied up; no sale in ${DEAD_DAYS} days` : `no sale in ${DEAD_DAYS} days`} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Low-stock items"
            actions={
              <Link href="/inventory/low-stock" className="text-xs font-medium text-brand-700 hover:underline">
                View all ({low.length})
              </Link>
            }
          />
          <Table>
            <THead>
              <TR className="hover:bg-transparent">
                <TH>Product</TH>
                <TH className="text-right">Stock</TH>
                <TH className="text-right">Reorder at</TH>
                <TH>Status</TH>
              </TR>
            </THead>
            <TBody>
              {low.length === 0 && <EmptyRow cols={4}>Nothing is below its reorder level.</EmptyRow>}
              {low.slice(0, 8).map((p) => (
                <TR key={p.id}>
                  <TD className="max-w-[14rem] truncate">{p.name}</TD>
                  <TD className="text-right tabular-nums">{p.stock_qty}</TD>
                  <TD className="text-right tabular-nums">{p.reorder_level}</TD>
                  <TD><StatusBadge status={p.stock_qty <= p.safety_stock ? "critical" : "low"} /></TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
        <Card>
          <CardHeader title={`Fast-moving (last ${SLOW_DAYS} days)`} />
          <Table>
            <THead>
              <TR className="hover:bg-transparent">
                <TH>Product</TH>
                <TH className="text-right">Sold</TH>
                <TH className="text-right">In stock</TH>
              </TR>
            </THead>
            <TBody>
              {flow.fast.length === 0 && <EmptyRow cols={3}>No sales in the last {SLOW_DAYS} days.</EmptyRow>}
              {flow.fast.slice(0, 8).map((p) => (
                <TR key={p.id}>
                  <TD className="max-w-[14rem] truncate">{p.name}</TD>
                  <TD className="text-right tabular-nums">{p.sold90}</TD>
                  <TD className="text-right tabular-nums">{p.stock}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
        <MoveTable title={`Slow-moving (sold in last ${DEAD_DAYS} days, not in last ${SLOW_DAYS})`} rows={flow.slow} showCost={showCost} />
        <MoveTable title={`Dead stock (no sale in ${DEAD_DAYS} days)`} rows={flow.dead} showCost={showCost} />
      </div>
    </section>
  );
}

function MoveTable({ title, rows, showCost }: { title: string; rows: ReturnType<typeof getStockFlow>["slow"]; showCost: boolean }) {
  return (
    <Card>
      <CardHeader title={title} />
      <Table>
        <THead>
          <TR className="hover:bg-transparent">
            <TH>Product</TH>
            <TH className="text-right">In stock</TH>
            <TH>Last sale</TH>
            {showCost && <TH className="text-right">Value</TH>}
          </TR>
        </THead>
        <TBody>
          {rows.length === 0 && <EmptyRow cols={showCost ? 4 : 3}>None.</EmptyRow>}
          {rows.slice(0, 8).map((p) => (
            <TR key={p.id}>
              <TD className="max-w-[14rem] truncate">{p.name}</TD>
              <TD className="text-right tabular-nums">{p.stock}</TD>
              <TD className="whitespace-nowrap text-stone-500">{p.lastSale ? formatDate(p.lastSale) : "never"}</TD>
              {showCost && <TD className="text-right tabular-nums">{compactINR(p.stock * p.purchasePrice)}</TD>}
            </TR>
          ))}
        </TBody>
      </Table>
      {rows.length > 8 && <p className="px-4 py-2 text-xs text-stone-500">Showing 8 of {rows.length}. Full list in the inventory report.</p>}
    </Card>
  );
}
