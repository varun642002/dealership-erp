import { ReorderTable } from "@/components/reorder/ReorderTable";
import { Button, ButtonLink, Card, CardBody, CardHeader, Input, PageHeader, Select, StatCard } from "@/components/ui";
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

  return (
    <>
      <PageHeader
        title="Inventory reorder planning"
        description="Compares stock and open orders with forecast demand over each product's lead time and recommends what to order."
        actions={<ButtonLink href="/forecasting" variant="secondary">Demand forecasting</ButtonLink>}
      />

      <div className="mb-6 grid grid-cols-3 gap-3">
        <StatCard label="Critical" value={<span className="text-red-600">{summary.critical}</span>} hint="below safety stock or lead-time demand" />
        <StatCard label="Reorder soon" value={<span className="text-amber-600">{summary.reorderSoon}</span>} hint="below target stock" />
        <StatCard label="Sufficient" value={<span className="text-brand-600">{summary.sufficient}</span>} hint="stock and open orders cover demand" />
      </div>

      <Card className="mb-4">
        <form className="flex flex-wrap items-end gap-3 p-4" method="get">
          <div className="w-44">
            <label htmlFor="r-status" className="mb-1 block text-sm font-medium text-stone-700">Status</label>
            <Select id="r-status" name="status" defaultValue={sp.status ?? ""}>
              <option value="">All</option>
              <option value="critical">Critical</option>
              <option value="reorder_soon">Reorder soon</option>
              <option value="sufficient">Sufficient</option>
            </Select>
          </div>
          <div className="w-56">
            <label htmlFor="r-cat" className="mb-1 block text-sm font-medium text-stone-700">Category</label>
            <Select id="r-cat" name="category" defaultValue={sp.category ?? ""}>
              <option value="">All categories</option>
              {categories.map(([id, name]) => (
                <option key={id} value={id}>{name}</option>
              ))}
            </Select>
          </div>
          <div className="min-w-48 flex-1">
            <label htmlFor="r-q" className="mb-1 block text-sm font-medium text-stone-700">Search</label>
            <Input id="r-q" name="q" defaultValue={sp.q ?? ""} placeholder="Product name or SKU" />
          </div>
          <Button type="submit" variant="secondary">Filter</Button>
          {(sp.status || sp.category || sp.q) && <ButtonLink href="/reorder" variant="ghost">Clear</ButtonLink>}
        </form>
      </Card>

      <ReorderTable key={`${sp.status}|${sp.category}|${sp.q}`} items={items} canCreate={canCreate} />

      <Card className="mt-6">
        <CardHeader title="How the recommendation is calculated" />
        <CardBody className="space-y-2 text-sm text-stone-700">
          <ul className="list-disc space-y-1 pl-5">
            <li><b>Demand over lead time</b> = forecast monthly demand x lead time (days) / 30. The forecast is the best-scoring model from the Demand forecasting module.</li>
            <li><b>Target stock</b> = demand over lead time + safety stock.</li>
            <li><b>Incoming</b> = quantity on purchase orders with status &quot;ordered&quot; (drafts and received orders do not count).</li>
            <li><b>Recommended order</b> = max(0, ceil(target - current stock - incoming)).</li>
            <li><b>Critical</b> (red): stock is at or below the safety stock, or stock + incoming is below the demand over the lead time.</li>
            <li><b>Reorder soon</b> (amber): stock + incoming is below the target. <b>Sufficient</b> (green): otherwise.</li>
            <li>Products with fewer than 12 months of sales borrow the category forecast, scaled by their share of the category&apos;s last 12 months (marked &quot;share&quot;).</li>
          </ul>
          <p className="text-xs text-stone-500">
            Example: forecast 35/month, lead time 30 days, safety stock 5, stock 12, incoming 5 gives target 40 and a recommended order of 40 - 12 - 5 = 23.
            Creating purchase orders makes one draft order per supplier, which you can review under Purchase orders.
          </p>
        </CardBody>
      </Card>
    </>
  );
}
