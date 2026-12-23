import { BadgePercent, BarChart3, IndianRupee, Package, Wallet } from "lucide-react";
import { BarChart } from "@/components/forecasting/BarChart";
import { KpiGrid, ReportActions, ReportTable, ReportToolbar } from "@/components/reports/ReportParts";
import { Card, EmptyState, PageHeader, StatCard } from "@/components/ui";
import { requirePerm } from "@/lib/auth";
import { compactINR, toLakh } from "@/lib/dashboard/format";
import { monthShortLabel, parseRange, rangeQuery } from "@/lib/dashboard/range";
import { getDb } from "@/lib/db";
import { formatINR, formatNumber } from "@/lib/money";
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

export const metadata = { title: "Sales report" };

function groupRows(rows: GroupRow[]): React.ReactNode[][] {
  return rows.map((r) => [r.label, r.invoices, formatNumber(r.units), formatINR(r.revenue)]);
}

export default async function SalesReportPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  await requirePerm("reports.sales");
  const range = parseRange(await searchParams);
  const db = getDb();
  const sum = salesSummary(db, range);
  const months = salesByMonth(db, range);
  const products = salesByProduct(db, range);
  const categories = salesByCategory(db, range);
  const types = salesByCustomerType(db, range);
  const districts = salesByDistrict(db, range);
  const saleTypes = salesBySaleType(db, range);
  const subsidy = subsidyByScheme(db, range);
  const groupCols = [{ header: "Group" }, { header: "Invoices", right: true }, { header: "Units", right: true }, { header: "Sales (incl. GST)", right: true }];

  return (
    <>
      <PageHeader
        title="Sales report"
        description="Invoiced sales (GST-inclusive, cancelled invoices excluded) for the selected period."
        icon={<BarChart3 />}
        actions={<ReportActions exportHref={`/reports/sales/export?${rangeQuery(range)}`} />}
      />
      <ReportToolbar id="sr" range={range} basePath="/reports/sales" />

      <KpiGrid>
        <StatCard icon={<IndianRupee />} label="Total sales" value={compactINR(sum.total)} hint={`${formatNumber(sum.invoices)} invoices, avg ${compactINR(sum.avgInvoice)}`} />
        <StatCard icon={<Package />} iconTone="info" label="Units sold" value={formatNumber(sum.units)} />
        <StatCard icon={<Wallet />} iconTone="earth" label="Collected" value={compactINR(sum.collected)} hint={`${compactINR(sum.outstanding)} outstanding`} />
        <StatCard icon={<BadgePercent />} iconTone="warning" label="Subsidy claimed" value={compactINR(sum.subsidy)} hint={`${compactINR(sum.loan)} financed by loans`} />
      </KpiGrid>

      <Card className="mb-5 print:break-inside-avoid" title="Sales by month" description="Rupees in lakh, GST-inclusive.">
        {months.length === 0 ? (
          <EmptyState compact title="No sales in this period" description="Try a wider date range." />
        ) : (
          <BarChart ariaLabel="Sales by month in lakh rupees" bars={months.map((m) => ({ label: monthShortLabel(m.month), value: toLakh(m.revenue), title: `${monthShortLabel(m.month)}: ${formatINR(m.revenue)}` }))} />
        )}
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <ReportTable
          title="By month"
          cols={[{ header: "Month" }, { header: "Invoices", right: true }, { header: "Units", right: true }, { header: "Sales (incl. GST)", right: true }]}
          rows={months.map((m) => [monthShortLabel(m.month), m.invoices, formatNumber(m.units), formatINR(m.revenue)])}
          foot={["Total", sum.invoices, formatNumber(sum.units), formatINR(sum.total)]}
        />
        <ReportTable title="By category" cols={[{ header: "Category" }, { header: "Type" }, { header: "Units", right: true }, { header: "Sales (incl. GST)", right: true }]} rows={categories.map((c) => [c.category, c.kind === "machine" ? "Machinery" : "Spare part", formatNumber(c.units), formatINR(c.revenue)])} />
        <ReportTable title="By customer type" cols={groupCols} rows={groupRows(types)} />
        <ReportTable title="By district" cols={groupCols} rows={groupRows(districts)} />
        <ReportTable
          title="By sale type"
          cols={[...groupCols, { header: "Loan amount", right: true }]}
          rows={saleTypes.map((r) => [r.label, r.invoices, formatNumber(r.units), formatINR(r.revenue), formatINR(r.loan)])}
        />
        <ReportTable
          title="Subsidy totals by scheme"
          cols={[{ header: "Scheme" }, { header: "Invoices", right: true }, { header: "Subsidy", right: true }]}
          rows={subsidy.map((s) => [s.scheme, s.invoices, formatINR(s.subsidy)])}
          foot={["Total", subsidy.reduce((a, s) => a + s.invoices, 0), formatINR(sum.subsidy)]}
          empty="No subsidised sales in this period."
        />
      </div>

      <ReportTable
        className="mt-5"
        title="By product"
        cols={[{ header: "SKU" }, { header: "Product" }, { header: "Category" }, { header: "Units", right: true }, { header: "Sales (incl. GST)", right: true }]}
        rows={products.map((p) => [p.sku, p.name, p.category, formatNumber(p.units), formatINR(p.revenue)])}
      />
    </>
  );
}
