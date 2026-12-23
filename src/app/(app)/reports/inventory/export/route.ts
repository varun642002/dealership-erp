import { requirePerm } from "@/lib/auth";
import { parseRange } from "@/lib/dashboard/range";
import { getDb } from "@/lib/db";
import { can } from "@/lib/permissions";
import { csvResponse, rs, sectionsCsv, type CsvRow } from "@/lib/reports/csv";
import { getStockFlow, MOVEMENT_LABELS, movementSummary, stockValuation, type StockFlowRow } from "@/lib/reports/inventory";

export async function GET(req: Request) {
  const user = await requirePerm("reports.stock");
  const showCost = can(user.role, "catalog.edit");
  const url = new URL(req.url);
  const range = parseRange({ from: url.searchParams.get("from") ?? undefined, to: url.searchParams.get("to") ?? undefined });
  const db = getDb();
  const flow = getStockFlow(db, range.to);
  const flowHeader = ["SKU", "Product", "Category", "In stock", "Sold last 90 days", "Sold last 180 days", "Last sale", ...(showCost ? ["Value at cost (INR)"] : [])];
  const flowRows = (rows: StockFlowRow[]): CsvRow[] =>
    rows.map((p) => [p.sku, p.name, p.category, p.stock, p.sold90, p.sold180, p.lastSale ?? "never", ...(showCost ? [rs(p.stock * p.purchasePrice)] : [])]);
  const csv = sectionsCsv(
    [
      {
        title: showCost ? "Stock valuation by category" : "Stock by category",
        header: ["Category", "Type", "Products", "Units", ...(showCost ? ["At cost (INR)", "At selling price (INR)"] : [])],
        rows: stockValuation(db).map((v) => [v.category, v.kind, v.products, v.units, ...(showCost ? [rs(v.costValue), rs(v.retailValue)] : [])]),
      },
      {
        title: "Stock movement summary",
        header: ["Movement", "Entries", "Units in", "Units out", "Net"],
        rows: movementSummary(db, range).map((m) => [MOVEMENT_LABELS[m.type] ?? m.type, m.movements, m.unitsIn, m.unitsOut, m.net]),
      },
      { title: "Fast-moving stock", header: flowHeader, rows: flowRows(flow.fast) },
      { title: "Slow-moving stock", header: flowHeader, rows: flowRows(flow.slow) },
      { title: "Dead stock", header: flowHeader, rows: flowRows(flow.dead) },
    ],
    [["Inventory report"], ["From", range.from], ["To", range.to]],
  );
  return csvResponse(csv, `inventory-report-${range.from}-to-${range.to}.csv`);
}
