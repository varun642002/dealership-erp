import Link from "next/link";
import { CalendarRange, Download, Layers, ListChecks, TrendingUp } from "lucide-react";
import { BarChart } from "@/components/forecasting/BarChart";
import { PrintButton } from "@/components/reports/PrintButton";
import { Badge, buttonClass, Card, EmptyRow, EmptyState, PageHeader, StatCard, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { requirePerm } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { monthLabel, todayString } from "@/lib/forecasting/months";
import { getCategoryForecasts } from "@/lib/forecasting/summary";
import { formatNumber } from "@/lib/money";

export const metadata = { title: "Forecast report" };

const HORIZON = 3;
const n1 = (v: number | null) => (v === null ? "-" : formatNumber(v, 1));

export default async function ForecastReportPage() {
  await requirePerm("forecast.view");
  const db = getDb();
  const asOf = todayString();
  const rows = getCategoryForecasts(db, { asOf, horizon: HORIZON });
  const withData = rows.filter((r) => r.model);
  const months = withData[0]?.months ?? [];
  const top = [...withData].sort((a, b) => b.total - a.total)[0];

  return (
    <>
      <PageHeader
        title="Demand forecast report"
        description={`Next ${HORIZON} months of unit demand for every category, from the model that scored best on held-out months.`}
        icon={<TrendingUp />}
        actions={
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <PrintButton />
            <a href="/reports/forecast/export" className={buttonClass("secondary")}>
              <Download size={16} /> Export CSV
            </a>
          </div>
        }
      />
      <p className="mb-4 hidden text-small text-muted print:block">As of {asOf}</p>

      <div className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 print:break-inside-avoid">
        <StatCard icon={<ListChecks />} label="Categories forecast" value={`${withData.length} / ${rows.length}`} hint="with enough sales history" />
        <StatCard icon={<Layers />} iconTone="info" label={`Units, next ${HORIZON} months`} value={formatNumber(withData.reduce((a, r) => a + r.total, 0), 0)} hint="all categories" />
        <StatCard icon={<TrendingUp />} iconTone="earth" label="Highest demand" value={<span className="text-lg">{top?.category ?? "-"}</span>} hint={top ? `${n1(top.total)} units` : undefined} />
        <StatCard icon={<CalendarRange />} iconTone="warning" label="Forecast window" value={<span className="text-lg">{months.length ? `${monthLabel(months[0])} - ${monthLabel(months[months.length - 1])}` : "-"}</span>} />
      </div>

      <Card className="mb-5 print:break-inside-avoid" title={`Forecast units, next ${HORIZON} months`} description="Per category, from each category's best-scoring model.">
        {withData.length === 0 ? (
          <EmptyState compact title="No category has enough sales history" description="At least 12 months of invoiced sales are needed to forecast a category." />
        ) : (
          <BarChart
            ariaLabel="Forecast units per category"
            bars={withData.map((r) => ({ label: r.category.length > 11 ? r.category.slice(0, 10) + "." : r.category, value: r.total, color: r.kind === "machine" ? "#478a38" : "#a8793f", title: `${r.category}: ${n1(r.total)} units` }))}
            legend={[{ label: "Machinery", color: "#478a38" }, { label: "Spare parts", color: "#a8793f" }]}
          />
        )}
      </Card>

      <Card className="overflow-hidden">
        <div className="border-b border-line-soft px-5 py-3.5">
          <h2 className="text-section text-ink">Category forecast and model accuracy</h2>
          <p className="mt-0.5 text-small text-muted">Open a category to see its full model comparison, seasonal pattern and breakdowns.</p>
        </div>
        <Table containerClassName="print:overflow-visible">
          <THead>
            <tr>
              <TH>Category</TH>
              <TH numeric>Months of history</TH>
              <TH numeric>Last 12 mo (units)</TH>
              {months.map((m) => (
                <TH key={m} numeric>{monthLabel(m)}</TH>
              ))}
              <TH numeric>Total</TH>
              <TH>Best model</TH>
              <TH numeric>MAE</TH>
              <TH numeric>RMSE</TH>
              <TH numeric>MAPE</TH>
            </tr>
          </THead>
          <TBody>
            {rows.length === 0 && <EmptyRow cols={9} title="No categories yet">Add product categories and invoice some sales to see forecasts.</EmptyRow>}
            {rows.map((r) => (
              <TR key={r.categoryId}>
                <TD>
                  <Link className="font-medium text-ink hover:text-brand-700 hover:underline" href={`/forecasting?s=category:${r.categoryId}&h=${HORIZON}`}>
                    {r.category}
                  </Link>{" "}
                  {r.kind === "part" && <Badge tone="earth" dot={false} size="sm">parts</Badge>}
                  {top && top.categoryId === r.categoryId && <Badge tone="success" dot={false} size="sm">highest demand</Badge>}
                </TD>
                <TD numeric>{r.historyMonths}</TD>
                <TD numeric>{formatNumber(r.last12)}</TD>
                {months.map((m, i) => (
                  <TD key={m} numeric>{r.model ? n1(r.forecast[i]) : "-"}</TD>
                ))}
                <TD numeric className="font-semibold text-ink">{r.model ? n1(r.total) : "-"}</TD>
                <TD>{r.model ? <Badge tone="neutral" dot={false}>{r.modelLabel}</Badge> : <span className="text-small text-muted">{r.warning ?? "no data"}</span>}</TD>
                <TD numeric>{n1(r.mae)}</TD>
                <TD numeric>{n1(r.rmse)}</TD>
                <TD numeric>{r.mape === null ? "n/a" : `${formatNumber(r.mape, 1)}%`}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>
      <p className="mt-3 text-small text-muted">
        Error metrics come from rolling-origin hold-out validation of the selected model (units per month). MAPE skips months with zero sales.
        Open Demand forecasting for the full model comparison, seasonal pattern and breakdowns of a category or product.
      </p>
    </>
  );
}
