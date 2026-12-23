import { requirePerm } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getStockRegister, getStockStatus, parseRegisterFilters, STOCK_STATUS_LABEL, toCsv } from "@/lib/inventory";
import { can } from "@/lib/permissions";
import { todayISO } from "@/lib/dates";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await requirePerm("catalog.view");
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const rows = getStockRegister(getDb(), parseRegisterFilters(sp));
  const showCost = can(user.role, "catalog.edit");

  const header = [
    "SKU", "Product", "Category", "Opening", "Purchases", "Sales", "Returns", "Transfers moved", "Adjustments", "Service use",
    "Current stock", "Reorder level", "Safety stock", "Status",
  ];
  if (showCost) header.push("Unit cost (INR)", "Stock value (INR)");

  const body = rows.map((r) => {
    const line: (string | number)[] = [
      r.sku, r.name, r.category, r.opening, r.purchases, r.sales, r.returns, r.transfers, r.adjustments, r.service_use,
      r.stock_qty, r.reorder_level, r.safety_stock, STOCK_STATUS_LABEL[getStockStatus(r)],
    ];
    if (showCost) line.push((r.purchase_price / 100).toFixed(2), ((r.purchase_price * r.stock_qty) / 100).toFixed(2));
    return line;
  });

  return new Response("\uFEFF" + toCsv(header, body), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="stock-register-${todayISO()}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
