import { AlertTriangle, Boxes, Package, Wallet } from "lucide-react";
import { BarChart } from "@/components/forecasting/BarChart";
import { CountBadge, KpiGrid, ReportActions, ReportTable, ReportToolbar } from "@/components/reports/ReportParts";
import { Card, PageHeader, StatCard } from "@/components/ui";
import { requirePerm } from "@/lib/auth";
import { compactINR, toLakh } from "@/lib/dashboard/format";
import { parseRange, rangeQuery } from "@/lib/dashboard/range";
import { formatDate } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { formatINR, formatNumber } from "@/lib/money";
import { can } from "@/lib/permissions";
import { DEAD_DAYS, getStockFlow, MOVEMENT_LABELS, movementSummary, SLOW_DAYS, stockTotals, stockValuation, type StockFlowRow } from "@/lib/reports/inventory";

export const metadata = { title: "Inventory report" };

export default async function InventoryReportPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const user = await requirePerm("reports.stock");
  const showCost = can(user.role, "catalog.edit");
  const range = parseRange(await searchParams);
  const db = getDb();
  const totals = stockTotals(db);
  const valuation = stockValuation(db);
  const movement = movementSummary(db, range);
  const flow = getStockFlow(db, range.to);

  const flowCols = [{ header: "SKU" }, { header: "Product" }, { header: "Category" }, { header: "In stock", right: true }, { header: "Sold 90d", right: true }, { header: "Last sale" }, ...(showCost ? [{ header: "Value at cost", right: true }] : [])];
  const flowRows = (rows: StockFlowRow[]) =>
    rows.map((p) => [p.sku, p.name, p.category, formatNumber(p.stock), formatNumber(p.sold90), p.lastSale ? formatDate(p.lastSale) : "never", ...(showCost ? [formatINR(p.stock * p.purchasePrice)] : [])]);

  return (
    <>
      <PageHeader
        title="Inventory report"
        description={`Stock position now; movement for the selected period; fast, slow and dead stock as of ${formatDate(range.to)}.`}
        icon={<Boxes />}
        actions={<ReportActions exportHref={`/reports/inventory/export?${rangeQuery(range)}`} />}
      />
      <ReportToolbar id="ir" range={range} basePath="/reports/inventory" />

      <KpiGrid>
        <StatCard icon={<Package />} iconTone="info" label="Active products" value={formatNumber(totals.products)} />
        <StatCard icon={<Boxes />} label="Units in stock" value={formatNumber(totals.units)} />
        {showCost ? (
          <StatCard icon={<Wallet />} iconTone="earth" label="Stock value (at cost)" value={compactINR(totals.costValue)} hint={`${compactINR(totals.retailValue)} at selling price`} />
        ) : (
          <StatCard icon={<AlertTriangle />} iconTone="warning" label="Low-stock items" value={totals.low} />
        )}
        <StatCard icon={<AlertTriangle />} iconTone="danger" label="Dead stock items" value={flow.dead.length} hint={`no sale in ${DEAD_DAYS} days`} />
      </KpiGrid>

      <Card
        className="mb-5 print:break-inside-avoid"
        title={showCost ? "Stock value by category" : "Units in stock by category"}
        description={showCost ? "At cost, rupees in lakh." : "Units on hand."}
      >
        <BarChart
          ariaLabel={showCost ? "Stock value at cost by category in lakh rupees" : "Units in stock by category"}
          bars={valuation.map((v) => ({
            label: v.category.length > 11 ? v.category.slice(0, 10) + "." : v.category,
            value: showCost ? toLakh(v.costValue) : v.units,
            title: showCost ? `${v.category}: ${formatINR(v.costValue)}` : `${v.category}: ${formatNumber(v.units)} units`,
          }))}
        />
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <ReportTable
          title={showCost ? "Stock valuation by category" : "Stock by category"}
          cols={[{ header: "Category" }, { header: "Products", right: true }, { header: "Units", right: true }, ...(showCost ? [{ header: "At cost", right: true }, { header: "At selling price", right: true }] : [])]}
          rows={valuation.map((v) => [v.category, v.products, formatNumber(v.units), ...(showCost ? [formatINR(v.costValue), formatINR(v.retailValue)] : [])])}
          foot={["Total", totals.products, formatNumber(totals.units), ...(showCost ? [formatINR(totals.costValue), formatINR(totals.retailValue)] : [])]}
          empty="No stock recorded"
          emptyHint="Add products and receive stock to see a valuation."
        />
        <ReportTable
          title="Stock movement summary"
          cols={[{ header: "Movement" }, { header: "Entries", right: true }, { header: "Units in", right: true }, { header: "Units out", right: true }, { header: "Net", right: true }]}
          rows={movement.map((m) => [MOVEMENT_LABELS[m.type] ?? m.type, m.movements, formatNumber(m.unitsIn), formatNumber(m.unitsOut), formatNumber(m.net)])}
          empty="No stock movements in this period."
        />
      </div>

      <ReportTable
        className="mt-5"
        title={`Fast-moving stock (sold in the ${SLOW_DAYS} days to ${formatDate(range.to)})`}
        badge={<CountBadge tone="success">{flow.fast.length} products</CountBadge>}
        cols={flowCols}
        rows={flowRows(flow.fast)}
        empty="No sales in that window."
      />
      <ReportTable
        className="mt-5"
        title={`Slow-moving stock (sold within ${DEAD_DAYS} days, none in the last ${SLOW_DAYS})`}
        badge={<CountBadge tone="warning">{flow.slow.length} products</CountBadge>}
        cols={flowCols}
        rows={flowRows(flow.slow)}
        empty="No slow-moving stock"
        emptyHint="Every product that sold recently is still selling."
      />
      <ReportTable
        className="mt-5"
        title={`Dead stock (in stock, no sale in ${DEAD_DAYS} days)`}
        badge={<CountBadge tone="danger">{flow.dead.length} products</CountBadge>}
        cols={flowCols}
        rows={flowRows(flow.dead)}
        empty="No dead stock"
        emptyHint={`Every product in stock has sold within ${DEAD_DAYS} days.`}
      />
    </>
  );
}
