import { PackageCheck } from "lucide-react";
import { ReorderSummary } from "@/components/reorder/ReorderSummary";
import { ReorderTable } from "@/components/reorder/ReorderTable";
import { Button, ButtonLink, Card, FilterBar, FilterSelect, PageHeader, ResultCount, SearchInput } from "@/components/ui";
import { requirePerm } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { can } from "@/lib/permissions";
import { getReorderSummary } from "@/lib/reorder/recommendations";

export const metadata = { title: "Reorder planning" };

type SP = { status?: string; category?: string; q?: string };

export default async function ReorderPage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requirePerm("reorder.view");
  const canCreate = can(user.role, "reorder.createpo");
  const sp = await searchParams;
  const summary = getReorderSummary(getDb());

  const categories = [...new Map(summary.items.map((i) => [i.categoryId, i.category])).entries()];
  const q = (sp.q ?? "").trim().toLowerCase();
  const items = summary.items.filter(
    (i) =>
      (!sp.status || i.status === sp.status) &&
      (!sp.category || String(i.categoryId) === sp.category) &&
      (!q || i.name.toLowerCase().includes(q) || i.sku.toLowerCase().includes(q)),
  );
  // most urgent first within the filtered list
  const rank = { critical: 0, reorder_soon: 1, sufficient: 2 } as const;
  items.sort((a, b) => rank[a.status] - rank[b.status] || b.recommended - a.recommended);

  const filtered = !!(sp.status || sp.category || sp.q);

  return (
    <>
      <PageHeader
        title="Inventory reorder planning"
        description="Compares stock and open orders with forecast demand over each product's lead time and recommends what to order."
        icon={<PackageCheck />}
        actions={
          <>
            <ButtonLink href="/procurement/orders" variant="ghost">Purchase orders</ButtonLink>
            <ButtonLink href="/forecasting" variant="secondary">Demand forecasting</ButtonLink>
          </>
        }
      />

      <ReorderSummary
        counts={{ critical: summary.critical, reorder_soon: summary.reorderSoon, sufficient: summary.sufficient }}
        active={sp.status}
        params={{ category: sp.category, q: sp.q }}
      />

      <ReorderTable
        key={`${sp.status}|${sp.category}|${sp.q}`}
        items={items}
        canCreate={canCreate}
        toolbar={
          <FilterBar>
            <SearchInput name="q" defaultValue={sp.q ?? ""} placeholder="Search product name or SKU" />
            <FilterSelect name="status" aria-label="Status" defaultValue={sp.status ?? ""}>
              <option value="">All statuses</option>
              <option value="critical">Critical</option>
              <option value="reorder_soon">Reorder soon</option>
              <option value="sufficient">Sufficient</option>
            </FilterSelect>
            <FilterSelect name="category" aria-label="Category" defaultValue={sp.category ?? ""}>
              <option value="">All categories</option>
              {categories.map(([id, name]) => (
                <option key={id} value={id}>{name}</option>
              ))}
            </FilterSelect>
            <Button type="submit" variant="secondary">Filter</Button>
            {filtered && <ButtonLink href="/reorder" variant="ghost">Clear</ButtonLink>}
            <ResultCount>{items.length} of {summary.items.length} products</ResultCount>
          </FilterBar>
        }
      />

      <Card className="mt-6" tone="muted" title="How the recommendation is calculated" description="The same rules apply to every product. Use How on a row to see its own numbers.">
        <ul className="list-disc space-y-1.5 pl-5 text-body text-stone-700">
          <li><b>Demand over lead time</b> = forecast monthly demand x lead time (days) / 30. The forecast is the best-scoring model from the Demand forecasting module.</li>
          <li><b>Target stock</b> = demand over lead time + safety stock.</li>
          <li><b>Incoming</b> = quantity on purchase orders with status &quot;ordered&quot; (drafts and received orders do not count).</li>
          <li><b>Recommended order</b> = max(0, ceil(target - current stock - incoming)).</li>
          <li><b>Critical</b> (red): stock is at or below the safety stock, or stock + incoming is below the demand over the lead time.</li>
          <li><b>Reorder soon</b> (amber): stock + incoming is below the target. <b>Sufficient</b> (green): otherwise.</li>
          <li>Products with fewer than 12 months of sales borrow the category forecast, scaled by their share of the category&apos;s last 12 months (marked &quot;share&quot;).</li>
        </ul>
        <p className="mt-3 text-small text-muted">
          Example: forecast 35/month, lead time 30 days, safety stock 5, stock 12, incoming 5 gives target 40 and a recommended order of 40 - 12 - 5 = 23.
          Creating purchase orders makes one draft order per supplier, which you can review under Purchase orders.
        </p>
      </Card>
    </>
  );
}
