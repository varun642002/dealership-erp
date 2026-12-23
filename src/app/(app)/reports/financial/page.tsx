import { Banknote, Coins, HandCoins, IndianRupee, Landmark, Receipt } from "lucide-react";
import { LineChart } from "@/components/forecasting/LineChart";
import { KpiGrid, ReportActions, ReportTable, ReportToolbar } from "@/components/reports/ReportParts";
import { Card, EmptyState, PageHeader, StatCard } from "@/components/ui";
import { getCashBook } from "@/lib/accounts/cashbook";
import { getPayablesSummary } from "@/lib/accounts/payables";
import { AGEING_BUCKETS, getReceivablesSummary } from "@/lib/accounts/receivables";
import { requirePerm } from "@/lib/auth";
import { compactINR, toLakh } from "@/lib/dashboard/format";
import { monthShortLabel, parseRange, rangeQuery } from "@/lib/dashboard/range";
import { formatDate } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { formatINR } from "@/lib/money";
import { cashByMode, financialsForRange, profitOf, sumFinancials } from "@/lib/reports/financial";

export const metadata = { title: "Financial report" };

const neg = (v: number) => <span className={v < 0 ? "text-danger-ink" : undefined}>{formatINR(v)}</span>;

export default async function FinancialReportPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  await requirePerm("reports.financial");
  const range = parseRange(await searchParams);
  const db = getDb();
  const rows = financialsForRange(db, range);
  const t = sumFinancials(rows);
  const recv = getReceivablesSummary(db);
  const pay = getPayablesSummary(db);
  const book = getCashBook(db, { from: range.from, to: range.to });
  const modes = cashByMode(book.entries);

  return (
    <>
      <PageHeader
        title="Financial report"
        description="Profit = sales (excl. GST) - purchase cost - expenses. Monthly figures cover whole calendar months. Gross sales include GST as invoiced."
        icon={<Landmark />}
        actions={<ReportActions exportHref={`/reports/financial/export?${rangeQuery(range)}`} />}
      />
      <ReportToolbar id="fr" range={range} basePath="/reports/financial" />

      <KpiGrid cols={5}>
        <StatCard icon={<IndianRupee />} label="Sales (incl. GST)" value={compactINR(t.sales)} />
        <StatCard icon={<Receipt />} iconTone="info" label="Sales (excl. GST)" value={compactINR(t.salesExGst)} hint="profit is based on this" />
        <StatCard icon={<Coins />} iconTone="earth" label="Purchase cost" value={compactINR(t.purchaseCost)} />
        <StatCard icon={<HandCoins />} iconTone="warning" label="Expenses" value={compactINR(t.expenses)} />
        <StatCard
          icon={<Banknote />}
          iconTone={t.profit >= 0 ? "success" : "danger"}
          label="Profit"
          value={<span className={t.profit >= 0 ? "text-success-ink" : "text-danger-ink"}>{compactINR(t.profit)}</span>}
          hint={`excl. GST; incl. service revenue ${compactINR(t.profit + t.serviceRevenue)}`}
        />
      </KpiGrid>

      <Card className="mb-5 print:break-inside-avoid" title="Sales, purchase cost and expenses by month" description="Sales excl. GST, rupees in lakh.">
        {rows.length < 2 ? (
          <EmptyState compact title="Not enough months to chart" description="Choose a range that covers at least two calendar months." />
        ) : (
          <LineChart
            ariaLabel="Sales, purchase cost and expenses by month in lakh rupees"
            labels={rows.map((r) => monthShortLabel(r.month))}
            height={280}
            series={[
              { name: "Sales (excl. GST)", color: "#127a4b", values: rows.map((r) => toLakh(r.salesExGst)) },
              { name: "Purchase cost", color: "#d9930d", values: rows.map((r) => toLakh(r.purchaseCost)) },
              { name: "Expenses", color: "#d64557", values: rows.map((r) => toLakh(r.expenses)) },
            ]}
          />
        )}
      </Card>

      <ReportTable
        title="Monthly profit and loss"
        cols={[{ header: "Month" }, { header: "Sales (incl. GST)", right: true }, { header: "Sales (excl. GST)", right: true }, { header: "Purchase cost", right: true }, { header: "Service revenue", right: true }, { header: "Parts revenue", right: true }, { header: "Expenses", right: true }, { header: "Profit", right: true }]}
        rows={rows.map((r) => [monthShortLabel(r.month), formatINR(r.sales), formatINR(r.salesExGst), formatINR(r.purchaseCost), formatINR(r.serviceRevenue), formatINR(r.partsRevenue), formatINR(r.expenses), neg(profitOf(r))])}
        foot={["Total", formatINR(t.sales), formatINR(t.salesExGst), formatINR(t.purchaseCost), formatINR(t.serviceRevenue), formatINR(t.partsRevenue), formatINR(t.expenses), neg(t.profit)]}
      />

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <ReportTable
          title={`Receivable ageing (as of ${formatDate(recv.asOf)})`}
          cols={[{ header: "Customer" }, ...AGEING_BUCKETS.map((b) => ({ header: `${b} days`, right: true })), { header: "Total", right: true }]}
          rows={recv.customers.map((c) => [c.name, ...AGEING_BUCKETS.map((b) => formatINR(c.buckets[b])), formatINR(c.outstanding)])}
          foot={["Total", ...AGEING_BUCKETS.map((b) => formatINR(recv.buckets[b])), formatINR(recv.total)]}
          empty="No outstanding receivables"
          emptyHint="Every invoice has been paid in full."
        />
        <ReportTable
          title={`Payables (as of ${formatDate(pay.asOf)})`}
          cols={[{ header: "Supplier" }, ...AGEING_BUCKETS.map((b) => ({ header: `${b} days`, right: true })), { header: "Total", right: true }]}
          rows={pay.suppliers.map((s) => [s.name, ...AGEING_BUCKETS.map((b) => formatINR(s.buckets[b])), formatINR(s.outstanding)])}
          foot={["Total", ...AGEING_BUCKETS.map((b) => formatINR(pay.buckets[b])), formatINR(pay.total)]}
          empty="No outstanding payables"
          emptyHint="All supplier bills are settled."
        />
        <ReportTable
          title={`Cash book summary, ${formatDate(range.from)} to ${formatDate(range.to)}`}
          cols={[{ header: "Mode" }, { header: "Received", right: true }, { header: "Paid out", right: true }, { header: "Net", right: true }]}
          rows={[
            ["Opening balance", "", "", formatINR(book.opening)],
            ...modes.map((m) => [m.mode.toUpperCase(), formatINR(m.inflow), formatINR(m.outflow), neg(m.inflow - m.outflow)]),
          ]}
          foot={["Closing balance", formatINR(book.totals.inflow), formatINR(book.totals.outflow), neg(book.totals.closing)]}
        />
      </div>
    </>
  );
}
