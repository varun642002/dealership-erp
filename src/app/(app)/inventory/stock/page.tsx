import Link from "next/link";
import { AlertTriangle, Boxes, Download, Layers, Package, Plus, Wallet } from "lucide-react";
import { Badge, Button, ButtonLink, EmptyRow, FilterBar, FilterSelect, PageHeader, ResultCount, SearchInput, StatCard, Table, TableCard, TBody, TD, TH, THead, TR } from "@/components/ui";
import { InventoryTabs } from "@/components/inventory/InventoryTabs";
import { StockBadge } from "@/components/inventory/StockBadge";
import { StockBar } from "@/components/inventory/StockBar";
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
        icon={<Boxes />}
        tabs={<InventoryTabs role={user.role} active="stock" />}
        actions={
          <ButtonLink href={`/inventory/stock/export${exportQs.size ? `?${exportQs}` : ""}`} prefetch={false} variant="secondary">
            <Download size={16} /> Export CSV
          </ButtonLink>
        }
      />

      <div className={`mb-5 grid grid-cols-2 gap-4 ${showCost ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
        <StatCard label="Products listed" value={formatNumber(rows.length)} icon={<Package />} iconTone="info" />
        <StatCard label="Units on hand" value={formatNumber(units)} icon={<Layers />} />
        <StatCard
          label="Low or critical"
          value={formatNumber(lowCount)}
          hint="At or below reorder level"
          icon={<AlertTriangle />}
          iconTone={lowCount > 0 ? "warning" : "success"}
          href={lowCount > 0 ? "/inventory/low-stock" : undefined}
        />
        {showCost && <StatCard label="Stock value (at cost)" value={formatINR(value)} icon={<Wallet />} iconTone="earth" />}
      </div>

      <TableCard
        toolbar={
          <FilterBar>
            <SearchInput name="q" defaultValue={filters.q} placeholder="Search name, SKU, brand or model" />
            <FilterSelect name="kind" aria-label="Type" defaultValue={filters.kind ?? ""}>
              <option value="">All types</option>
              <option value="machine">Machinery</option>
              <option value="part">Spare parts</option>
            </FilterSelect>
            <FilterSelect name="category" aria-label="Category" defaultValue={filters.categoryId ?? ""}>
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </FilterSelect>
            <FilterSelect name="status" aria-label="Stock level" defaultValue={filters.status}>
              <option value="all">All levels</option>
              <option value="low">Low stock only</option>
            </FilterSelect>
            <Button type="submit" variant="secondary">Filter</Button>
            {filtered && <ButtonLink href="/inventory/stock" variant="ghost">Clear</ButtonLink>}
            <ResultCount>{rows.length} {rows.length === 1 ? "product" : "products"}</ResultCount>
          </FilterBar>
        }
        footer={
          <p className="border-t border-line-soft px-4 py-3 text-small text-muted">
            Current = opening + purchases - sales + returns +/- adjustments - service use. Transfers between locations move stock without changing the total.
          </p>
        }
      >
        <Table stickyHeader>
          <THead>
            <tr>
              <TH>Product</TH>
              <TH>Category</TH>
              <TH numeric>Opening</TH>
              <TH numeric>Purchases</TH>
              <TH numeric>Sales</TH>
              <TH numeric>Returns</TH>
              <TH numeric>Transfers</TH>
              <TH numeric>Adjust.</TH>
              <TH numeric>Current</TH>
              <TH>Status</TH>
            </tr>
          </THead>
          <TBody>
            {rows.length === 0 && (
              <EmptyRow
                cols={10}
                title={filtered ? "No products match these filters" : "No stock to show yet"}
                action={
                  filtered ? (
                    <ButtonLink href="/inventory/stock" variant="secondary" size="sm">Clear filters</ButtonLink>
                  ) : showCost ? (
                    <ButtonLink href="/products/new" size="sm"><Plus size={14} /> Add a product</ButtonLink>
                  ) : undefined
                }
              >
                {filtered ? "Try a different search or widen the filters." : "Products appear here once they are added to the catalogue."}
              </EmptyRow>
            )}
            {rows.map((r) => {
              const status = getStockStatus(r);
              return (
                <TR key={r.id} className={status === "critical" ? "bg-danger-soft/40" : status === "low" ? "bg-warning-soft/40" : undefined}>
                  <TD>
                    <Link href={`/inventory/stock/${r.id}`} className="font-medium text-ink hover:text-brand-700">
                      {r.name}
                    </Link>
                    <div className="text-small text-muted">
                      {r.sku}
                      {r.serialized ? " - serialized" : ""}
                    </div>
                  </TD>
                  <TD>
                    <Badge tone={r.kind === "machine" ? "earth" : "info"} dot={false}>{r.category}</Badge>
                  </TD>
                  <TD numeric>{formatNumber(r.opening)}</TD>
                  <TD numeric>{formatNumber(r.purchases)}</TD>
                  <TD numeric>{formatNumber(r.sales)}</TD>
                  <TD numeric>{formatNumber(r.returns)}</TD>
                  <TD numeric>{formatNumber(r.transfers)}</TD>
                  <TD numeric className={r.adjustments > 0 ? "text-success-ink" : r.adjustments < 0 ? "text-danger-ink" : undefined}>
                    {r.adjustments > 0 ? `+${r.adjustments}` : formatNumber(r.adjustments)}
                  </TD>
                  <TD numeric>
                    <StockBar product={r} />
                  </TD>
                  <TD>
                    <StockBadge product={r} />
                  </TD>
                </TR>
              );
            })}
          </TBody>
        </Table>
      </TableCard>
    </>
  );
}
