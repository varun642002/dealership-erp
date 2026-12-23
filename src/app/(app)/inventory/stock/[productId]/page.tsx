import { notFound } from "next/navigation";
import { Activity, AlertTriangle, Layers, Package, ShieldCheck } from "lucide-react";
import { Badge, ButtonLink, EmptyRow, PageHeader, ResultCount, StatCard, Table, TableCard, TBody, TD, TH, THead, TR, Toolbar } from "@/components/ui";
import type { Tone } from "@/components/ui";
import { InventoryTabs } from "@/components/inventory/InventoryTabs";
import { StockBadge } from "@/components/inventory/StockBadge";
import { StockBar } from "@/components/inventory/StockBar";
import { requirePerm } from "@/lib/auth";
import { formatDateTime } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { getLedger, getStockStatus } from "@/lib/inventory";
import { formatNumber } from "@/lib/money";
import { getProduct } from "@/lib/products";

export const metadata = { title: "Stock ledger" };

const TYPE_TONE: Record<string, Tone> = {
  opening: "neutral",
  purchase: "success",
  sale: "danger",
  transfer: "info",
  return: "warning",
  adjustment: "earth",
  service_use: "danger",
};
const TYPE_LABEL: Record<string, string> = {
  opening: "Opening",
  purchase: "Purchase",
  sale: "Sale",
  transfer: "Transfer",
  return: "Return",
  adjustment: "Adjustment",
  service_use: "Service use",
};

export default async function LedgerPage({ params }: { params: Promise<{ productId: string }> }) {
  const user = await requirePerm("catalog.view");
  const id = Number((await params).productId);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const db = getDb();
  const product = getProduct(db, id);
  if (!product) notFound();
  const ledger = getLedger(db, id);
  const rows = [...ledger].reverse();
  const status = getStockStatus(product);

  return (
    <>
      <PageHeader
        backHref="/inventory/stock"
        backLabel="Stock register"
        title={product.name}
        description={`Stock ledger - ${product.sku} - ${product.category}`}
        icon={<Package />}
        badges={<StockBadge product={product} />}
        tabs={<InventoryTabs role={user.role} active="stock" />}
        actions={
          <>
            <ButtonLink href={`/products/${id}`} variant="secondary">Product details</ButtonLink>
            {status !== "ok" && (
              <ButtonLink href="/inventory/low-stock" variant="soft">
                <AlertTriangle size={15} /> Low stock list
              </ButtonLink>
            )}
          </>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Current stock"
          value={formatNumber(product.stock_qty)}
          icon={<Layers />}
          iconTone={status === "critical" ? "danger" : status === "low" ? "warning" : "success"}
          hint={<StockBar product={product} align="left" showQty={false} className="w-full max-w-32" />}
        />
        <StatCard label="Reorder level" value={formatNumber(product.reorder_level)} icon={<AlertTriangle />} iconTone="warning" hint="Flagged low at or below this" />
        <StatCard label="Safety stock" value={formatNumber(product.safety_stock)} icon={<ShieldCheck />} iconTone="danger" hint="Flagged critical at or below this" />
        <StatCard label="Movements" value={formatNumber(ledger.length)} icon={<Activity />} iconTone="info" hint="Recorded in the ledger" />
      </div>

      <TableCard
        toolbar={
          <Toolbar>
            <h2 className="text-section text-ink">Movement history</h2>
            <ResultCount>{rows.length} {rows.length === 1 ? "entry" : "entries"}, newest first</ResultCount>
          </Toolbar>
        }
      >
        <Table>
          <THead>
            <tr>
              <TH>Date</TH>
              <TH>Type</TH>
              <TH numeric>In</TH>
              <TH numeric>Out</TH>
              <TH numeric>Balance</TH>
              <TH>Reference / note</TH>
              <TH>By</TH>
            </tr>
          </THead>
          <TBody>
            {rows.length === 0 && (
              <EmptyRow cols={7} title="No stock movements yet">
                Purchases, sales, transfers and adjustments for this product will be listed here.
              </EmptyRow>
            )}
            {rows.map((m) => (
              <TR key={m.id}>
                <TD className="whitespace-nowrap text-muted">{formatDateTime(m.at)}</TD>
                <TD>
                  <Badge tone={TYPE_TONE[m.type] ?? "neutral"}>{TYPE_LABEL[m.type] ?? m.type}</Badge>
                </TD>
                <TD numeric className="text-success-ink">{m.qty_delta > 0 ? `+${m.qty_delta}` : ""}</TD>
                <TD numeric className="text-danger-ink">{m.qty_delta < 0 ? m.qty_delta : ""}</TD>
                <TD numeric className="font-semibold">{formatNumber(m.balance)}</TD>
                <TD className="text-muted">
                  {[m.ref_type ? `${m.ref_type.replace(/_/g, " ")}${m.ref_id ? ` #${m.ref_id}` : ""}` : null, m.note].filter(Boolean).join(" - ") || "-"}
                </TD>
                <TD className="text-muted">{m.user_name ?? "System"}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </TableCard>
    </>
  );
}
