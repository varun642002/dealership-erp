import Link from "next/link";
import { Download } from "lucide-react";
import { Badge, ButtonLink, Card, EmptyRow, Input, PageHeader, Select, StatCard, Table, TBody, TD, TH, THead, TR, buttonClass } from "@/components/ui";
import { InventoryTabs } from "@/components/inventory/InventoryTabs";
import { StockBadge } from "@/components/inventory/StockBadge";
import { requirePerm } from "@/lib/auth";
import { all, getDb } from "@/lib/db";
import { getStockRegister, getStockStatus, parseRegisterFilters } from "@/lib/inventory";
import { formatINR, formatNumber } from "@/lib/money";
import { can } from "@/lib/permissions";

export const metadata = { title: "Stock register" };

export default async function StockRegisterPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePerm("catalog.view");
  const sp = await searchParams;
  const filters = parseRegisterFilters(sp);
  const db = getDb();
  const rows = getStockRegister(db, filters);
  const categories = all<{ id: number; name: string; kind: string }>(db, "SELECT id, name, kind FROM categories ORDER BY kind, name");
  const showCost = can(user.role, "catalog.edit");

  const units = rows.reduce((s, r) => s + r.stock_qty, 0);
  const lowCount = rows.filter((r) => getStockStatus(r) !== "ok").length;
  const value = rows.reduce((s, r) => s + r.stock_qty * r.purchase_price, 0);

  const exportQs = new URLSearchParams();
  if (filters.q) exportQs.set("q", filters.q);
  if (filters.kind) exportQs.set("kind", filters.kind);
  if (filters.categoryId) exportQs.set("category", String(filters.categoryId));
  if (filters.status === "low") exportQs.set("status", "low");
  const filtered = !!(filters.q || filters.kind || filters.categoryId || filters.status === "low");

  return (
    <>
      <PageHeader
        title="Inventory"
        description="Stock register derived from the stock movement ledger."
        actions={
          <Link href={`/inventory/stock/export${exportQs.size ? `?${exportQs}` : ""}`} prefetch={false} className={buttonClass("secondary")}>
            <Download size={16} /> Export CSV
          </Link>
        }
      />
      <InventoryTabs role={user.role} active="stock" />

      <div className={`mb-5 grid grid-cols-2 gap-4 ${showCost ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
        <StatCard label="Products listed" value={formatNumber(rows.length)} />
        <StatCard label="Units on hand" value={formatNumber(units)} />
        <StatCard label="Low / critical" value={formatNumber(lowCount)} hint="At or below reorder level" />
        {showCost && <StatCard label="Stock value (at cost)" value={formatINR(value)} />}
      </div>

      <Card>
        <form method="get" className="flex flex-wrap items-end gap-3 border-b border-stone-100 p-4">
          <div className="min-w-48 flex-1">
            <label htmlFor="q" className="mb-1 block text-xs font-medium text-stone-600">Search</label>
            <Input id="q" name="q" defaultValue={filters.q} placeholder="Name, SKU, brand or model" />
          </div>
          <div>
            <label htmlFor="kind" className="mb-1 block text-xs font-medium text-stone-600">Type</label>
            <Select id="kind" name="kind" defaultValue={filters.kind ?? ""}>
              <option value="">All</option>
              <option value="machine">Machinery</option>
              <option value="part">Spare parts</option>
            </Select>
          </div>
          <div>
            <label htmlFor="category" className="mb-1 block text-xs font-medium text-stone-600">Category</label>
            <Select id="category" name="category" defaultValue={filters.categoryId ?? ""}>
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="status" className="mb-1 block text-xs font-medium text-stone-600">Level</label>
            <Select id="status" name="status" defaultValue={filters.status}>
              <option value="all">All</option>
              <option value="low">Low stock only</option>
            </Select>
          </div>
          <button type="submit" className={buttonClass("primary")}>Filter</button>
          {filtered && <ButtonLink href="/inventory/stock" variant="ghost">Clear</ButtonLink>}
        </form>

        <Table>
          <THead>
            <tr>
              <TH>Product</TH>
              <TH>Category</TH>
              <TH className="text-right">Opening</TH>
              <TH className="text-right">Purchases</TH>
              <TH className="text-right">Sales</TH>
              <TH className="text-right">Returns</TH>
              <TH className="text-right">Transfers</TH>
              <TH className="text-right">Adjust.</TH>
              <TH className="text-right">Current</TH>
              <TH>Status</TH>
            </tr>
          </THead>
          <TBody>
            {rows.length === 0 && <EmptyRow cols={10}>No products match these filters.</EmptyRow>}
            {rows.map((r) => (
              <TR key={r.id}>
                <TD>
                  <Link href={`/inventory/stock/${r.id}`} className="font-medium text-stone-900 hover:text-brand-700">
                    {r.name}
                  </Link>
                  <div className="text-xs text-stone-500">
                    {r.sku}
                    {r.serialized ? " - serialized" : ""}
                  </div>
                </TD>
                <TD>
                  <Badge tone={r.kind === "machine" ? "earth" : "blue"}>{r.category}</Badge>
                </TD>
                <TD className="text-right tabular-nums">{formatNumber(r.opening)}</TD>
                <TD className="text-right tabular-nums">{formatNumber(r.purchases)}</TD>
                <TD className="text-right tabular-nums">{formatNumber(r.sales)}</TD>
                <TD className="text-right tabular-nums">{formatNumber(r.returns)}</TD>
                <TD className="text-right tabular-nums">{formatNumber(r.transfers)}</TD>
                <TD className="text-right tabular-nums">{r.adjustments > 0 ? `+${r.adjustments}` : formatNumber(r.adjustments)}</TD>
                <TD className="text-right font-semibold tabular-nums">{formatNumber(r.stock_qty)}</TD>
                <TD>
                  <StockBadge product={r} />
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
        <p className="border-t border-stone-100 px-4 py-3 text-xs text-stone-500">
          Current = opening + purchases - sales + returns +/- adjustments - service use. Transfers between locations move stock without changing the total.
        </p>
      </Card>
    </>
  );
}
