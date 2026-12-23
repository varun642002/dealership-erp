import { notFound } from "next/navigation";
import { Badge, ButtonLink, Card, EmptyRow, PageHeader, StatCard, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import type { Tone } from "@/components/ui";
import { InventoryTabs } from "@/components/inventory/InventoryTabs";
import { StockBadge } from "@/components/inventory/StockBadge";
import { requirePerm } from "@/lib/auth";
import { formatDateTime } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { getLedger } from "@/lib/inventory";
import { formatNumber } from "@/lib/money";
import { getProduct } from "@/lib/products";

export const metadata = { title: "Stock ledger" };

const TYPE_TONE: Record<string, Tone> = {
  opening: "gray",
  purchase: "green",
  sale: "red",
  transfer: "blue",
  return: "amber",
  adjustment: "earth",
  service_use: "red",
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

  return (
    <>
      <PageHeader
        title={product.name}
        description={`Stock ledger - ${product.sku}`}
        actions={
          <>
            <ButtonLink href={`/products/${id}`} variant="secondary">Product details</ButtonLink>
            <ButtonLink href="/inventory/stock" variant="ghost">Back to register</ButtonLink>
          </>
        }
      />
      <InventoryTabs role={user.role} active="stock" />
      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Current stock" value={formatNumber(product.stock_qty)} />
        <StatCard label="Reorder level" value={formatNumber(product.reorder_level)} />
        <StatCard label="Safety stock" value={formatNumber(product.safety_stock)} />
        <StatCard label="Status" value={<StockBadge product={product} />} />
      </div>
      <Card>
        <Table>
          <THead>
            <tr>
              <TH>Date</TH>
              <TH>Type</TH>
              <TH className="text-right">In</TH>
              <TH className="text-right">Out</TH>
              <TH className="text-right">Balance</TH>
              <TH>Reference / note</TH>
              <TH>By</TH>
            </tr>
          </THead>
          <TBody>
            {rows.length === 0 && <EmptyRow cols={7}>No stock movements recorded for this product yet.</EmptyRow>}
            {rows.map((m) => (
              <TR key={m.id}>
                <TD className="whitespace-nowrap text-stone-600">{formatDateTime(m.at)}</TD>
                <TD>
                  <Badge tone={TYPE_TONE[m.type] ?? "gray"}>{TYPE_LABEL[m.type] ?? m.type}</Badge>
                </TD>
                <TD className="text-right tabular-nums text-green-700">{m.qty_delta > 0 ? `+${m.qty_delta}` : ""}</TD>
                <TD className="text-right tabular-nums text-red-700">{m.qty_delta < 0 ? m.qty_delta : ""}</TD>
                <TD className="text-right font-semibold tabular-nums">{formatNumber(m.balance)}</TD>
                <TD className="text-stone-600">
                  {[m.ref_type ? `${m.ref_type.replace(/_/g, " ")}${m.ref_id ? ` #${m.ref_id}` : ""}` : null, m.note].filter(Boolean).join(" - ") || "-"}
                </TD>
                <TD className="text-stone-600">{m.user_name ?? "System"}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>
    </>
  );
}
