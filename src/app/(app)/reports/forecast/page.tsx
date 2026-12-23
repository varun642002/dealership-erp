import { BarChart } from "@/components/forecasting/BarChart";
import { Badge, ButtonLink, Card, CardBody, CardHeader, EmptyRow, PageHeader, StatCard, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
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
        actions={<ButtonLink href="/reports/forecast/export" variant="secondary">Export CSV</ButtonLink>}
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Categories forecast" value={`${withData.length} / ${rows.length}`} hint="with enough sales history" />
        <StatCard label={`Units, next ${HORIZON} months`} value={formatNumber(withData.reduce((a, r) => a + r.total, 0), 0)} hint="all categories" />
        <StatCard label="Highest demand" value={<span className="text-lg">{top?.category ?? "-"}</span>} hint={top ? `${n1(top.total)} units` : undefined} />
        <StatCard label="Forecast window" value={months.length ? `${monthLabel(months[0])} - ${monthLabel(months[months.length - 1])}` : "-"} />
      </div>

      <Card className="mb-6">
        <CardHeader title={`Forecast units, next ${HORIZON} months, by category`} />
        <CardBody>
          <BarChart
            ariaLabel="Forecast units per category"
            bars={withData.map((r) => ({ label: r.category.length > 11 ? r.category.slice(0, 10) + "." : r.category, value: r.total, color: r.kind === "machine" ? "#478a38" : "#a8793f", title: `${r.category}: ${n1(r.total)} units` }))}
            legend={[{ label: "Machinery", color: "#478a38" }, { label: "Spare parts", color: "#a8793f" }]}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Category forecast and model accuracy" />
        <Table>
          <THead>
            <TR className="hover:bg-transparent">
              <TH>Category</TH>
              <TH className="text-right">Months of history</TH>
              <TH className="text-right">Last 12 mo (units)</TH>
              {months.map((m) => (
                <TH key={m} className="text-right">{monthLabel(m)}</TH>
              ))}
              <TH className="text-right">Total</TH>
              <TH>Best model</TH>
              <TH className="text-right">MAE</TH>
              <TH className="text-right">RMSE</TH>
              <TH className="text-right">MAPE</TH>
            </TR>
          </THead>
          <TBody>
            {rows.length === 0 && <EmptyRow cols={9} />}
            {rows.map((r) => (
              <TR key={r.categoryId}>
                <TD>
                  <span className="font-medium">{r.category}</span> {r.kind === "part" && <Badge tone="earth">parts</Badge>}
                </TD>
                <TD className="text-right tabular-nums">{r.historyMonths}</TD>
                <TD className="text-right tabular-nums">{formatNumber(r.last12)}</TD>
                {months.map((m, i) => (
                  <TD key={m} className="text-right tabular-nums">{r.model ? n1(r.forecast[i]) : "-"}</TD>
                ))}
                <TD className="text-right font-semibold tabular-nums">{r.model ? n1(r.total) : "-"}</TD>
                <TD>{r.model ? r.modelLabel : <span className="text-xs text-stone-500">{r.warning ?? "no data"}</span>}</TD>
                <TD className="text-right tabular-nums">{n1(r.mae)}</TD>
                <TD className="text-right tabular-nums">{n1(r.rmse)}</TD>
                <TD className="text-right tabular-nums">{r.mape === null ? "n/a" : `${formatNumber(r.mape, 1)}%`}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>
      <p className="mt-3 text-xs text-stone-500">
        Error metrics come from rolling-origin hold-out validation of the selected model (units per month). MAPE skips months with zero sales.
        Open Demand forecasting for the full model comparison, seasonal pattern and breakdowns of a category or product.
      </p>
    </>
  );
}
