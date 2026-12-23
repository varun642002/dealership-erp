import { requirePerm } from "@/lib/auth";
import { parseRange } from "@/lib/dashboard/range";
import { getDb } from "@/lib/db";
import { csvResponse, rs, sectionsCsv } from "@/lib/reports/csv";
import {
  salesByCategory,
  salesByCustomerType,
  salesByDistrict,
  salesByMonth,
  salesByProduct,
  salesBySaleType,
  salesSummary,
  subsidyByScheme,
  type GroupRow,
} from "@/lib/reports/sales";

export async function GET(req: Request) {
  await requirePerm("reports.sales");
  const url = new URL(req.url);
  const range = parseRange({ from: url.searchParams.get("from") ?? undefined, to: url.searchParams.get("to") ?? undefined });
  const db = getDb();
  const sum = salesSummary(db, range);
  const group = (title: string, label: string, rows: GroupRow[]) => ({
    title,
    header: [label, "Invoices", "Units", "Sales incl GST (INR)", "Loan (INR)", "Subsidy (INR)"],
    rows: rows.map((r) => [r.label, r.invoices, r.units, rs(r.revenue), rs(r.loan), rs(r.subsidy)]),
  });
  const csv = sectionsCsv(
    [
      {
        title: "Summary",
        header: ["Invoices", "Units", "Sales incl GST (INR)", "Taxable (INR)", "Collected (INR)", "Outstanding (INR)", "Subsidy (INR)", "Loan (INR)"],
        rows: [[sum.invoices, sum.units, rs(sum.total), rs(sum.taxable), rs(sum.collected), rs(sum.outstanding), rs(sum.subsidy), rs(sum.loan)]],
      },
      {
        title: "By month",
        header: ["Month", "Invoices", "Units", "Sales incl GST (INR)"],
        rows: salesByMonth(db, range).map((m) => [m.month, m.invoices, m.units, rs(m.revenue)]),
      },
      {
        title: "By product",
        header: ["SKU", "Product", "Category", "Units", "Sales incl GST (INR)"],
        rows: salesByProduct(db, range).map((p) => [p.sku, p.name, p.category, p.units, rs(p.revenue)]),
      },
      {
        title: "By category",
        header: ["Category", "Type", "Units", "Sales incl GST (INR)"],
        rows: salesByCategory(db, range).map((c) => [c.category, c.kind, c.units, rs(c.revenue)]),
      },
      group("By customer type", "Customer type", salesByCustomerType(db, range)),
      group("By district", "District", salesByDistrict(db, range)),
      group("By sale type", "Sale type", salesBySaleType(db, range)),
      {
        title: "Subsidy by scheme",
        header: ["Scheme", "Invoices", "Subsidy (INR)"],
        rows: subsidyByScheme(db, range).map((s) => [s.scheme, s.invoices, rs(s.subsidy)]),
      },
    ],
    [["Sales report"], ["From", range.from], ["To", range.to]],
  );
  return csvResponse(csv, `sales-report-${range.from}-to-${range.to}.csv`);
}
