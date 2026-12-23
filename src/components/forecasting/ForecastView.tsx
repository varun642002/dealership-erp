import Link from "next/link";
import { Badge, Card, CardBody, CardHeader, EmptyRow, StatCard, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import type { Breakdowns, DimensionRow } from "@/lib/forecasting/data";
import { MODEL_LABELS } from "@/lib/forecasting/models";
import { monthLabel, monthShort, type Season } from "@/lib/forecasting/months";
import type { ForecastRun, ModelRow } from "@/lib/forecasting/run";
import { formatDateTime } from "@/lib/dates";
import { formatINR, formatNumber } from "@/lib/money";
import { BarChart } from "./BarChart";
import { LineChart, MODEL_COLORS } from "./LineChart";

export const SEASON_COLORS: Record<Season, string> = { Kharif: "#478a38", Rabi: "#0284c7", Zaid: "#d97706" };

export const TABS = [
  { key: "month", label: "By month" },
  { key: "season", label: "By season" },
  { key: "year", label: "By year" },
  { key: "region", label: "By region" },
  { key: "segment", label: "By customer segment" },
] as const;

const SEGMENT_LABELS: Record<string, string> = {
  small_farmer: "Small farmer",
  large_farmer: "Large farmer",
  contractor: "Contractor",
  agri_business: "Agri business",
  institution: "Institution",
  unknown: "Unknown",
};

const n1 = (v: number | null | undefined) => (v === null || v === undefined || !Number.isFinite(v) ? "-" : formatNumber(v, 1));
const pct = (v: number | null | undefined) => (v === null || v === undefined || !Number.isFinite(v) ? "n/a" : `${formatNumber(v, 1)}%`);

function paramSummary(m: ModelRow): string {
  const skip = new Set(["sse", "aicc", "seasonal", "p", "d", "q", "P", "D", "Q", "period", "order", "seasonalOrder", "fallback"]);
  const parts: string[] = [];
  if (m.params.order) parts.push(`order ${m.params.order}${m.params.seasonalOrder ? m.params.seasonalOrder : ""}`);
  if (m.params.fallback) parts.push(`fell back to ${m.params.fallback} (< 24 months)`);
  for (const [k, v] of Object.entries(m.params)) if (!skip.has(k)) parts.push(`${k}=${typeof v === "number" ? v : String(v)}`);
  return parts.join(", ") || "-";
}

export type ViewRun = ForecastRun & { runId?: number; runAt?: string; runByName?: string | null };

export function ForecastView({
  run,
  preview,
  breakdowns,
  tab,
  tabHref,
}: {
  run: ViewRun;
  preview: boolean;
  breakdowns: Breakdowns;
  tab: string;
  tabHref: (key: string) => string;
}) {
  const sel = run.models.find((m) => m.selected) ?? null;
  const hist = run.history;

  if (hist.values.length === 0 || !sel) {
    return (
      <Card>
        <CardBody>
          <p className="text-sm text-stone-600">{run.warning ?? "No sales history for this selection yet."}</p>
        </CardBody>
      </Card>
    );
  }

  const labels = [...hist.months.map(monthShort), ...run.futureMonths.map(monthShort)];
  const nh = hist.values.length;
  const lastActual = hist.values[nh - 1];
  const fc = run.forecast;
  const rmse = sel.rmse ?? 0;
  const actualSeries = [...hist.values, ...run.futureMonths.map(() => null)] as (number | null)[];
  const fcSeries = [...hist.values.map((_, i) => (i === nh - 1 ? lastActual : null)), ...fc] as (number | null)[];
  const lower = [...hist.values.map(() => null), ...fc.map((v) => Math.max(0, v - rmse))] as (number | null)[];
  const upper = [...hist.values.map(() => null), ...fc.map((v) => v + rmse)] as (number | null)[];

  const total = fc.reduce((a, b) => a + b, 0);
  const others = run.models.filter((m) => m.available && m.forecast);
  const profile = breakdowns.byMonth;
  const ho = run.holdout;
  const hoPred = sel.holdout;

  return (
    <div className="space-y-6">
      {preview && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Preview only: this forecast has not been saved. Press &quot;Run forecast&quot; to store it in the run history.
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Best model" value={<span className="text-lg">{MODEL_LABELS[sel.model]}</span>} hint={`RMSE ${n1(sel.rmse)} units / month`} />
        <StatCard label="Next month" value={n1(fc[0])} hint={`${monthLabel(run.futureMonths[0])}, units`} />
        <StatCard label={`Next ${run.horizon} month${run.horizon > 1 ? "s" : ""}`} value={n1(total)} hint="total units" />
        <StatCard label="History used" value={`${nh} months`} hint={`${monthLabel(hist.months[0])} to ${monthLabel(hist.months[nh - 1])}`} />
      </div>

      <Card>
        <CardHeader title="Sales history and forecast (units per month)" />
        <CardBody>
          <LineChart
            ariaLabel="Monthly units sold with forecast"
            labels={labels}
            forecastFrom={nh}
            series={[
              { name: "Actual units", color: "#36702b", values: actualSeries },
              { name: `Forecast (${MODEL_LABELS[sel.model]})`, color: "#a8793f", values: fcSeries, dashed: true, markers: false, width: 2.5 },
            ]}
            band={{ lower, upper, color: "#a8793f", label: `Forecast +/- RMSE (${n1(rmse)}); indicative, not a confidence interval` }}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Model comparison (rolling-origin hold-out)" />
        <div className="px-5 pb-1 pt-3 text-xs text-stone-500">
          Each model is trained on earlier months only and tested on the next {run.cv.testSize} months
          {run.cv.folds > 1 ? `, repeated for ${run.cv.folds} rolling origins` : ""}; errors are pooled. The model with the lowest RMSE (ties: MAE) is selected.
          MAPE ignores months with zero sales; sMAPE counts them.
        </div>
        <Table>
          <THead>
            <TR className="hover:bg-transparent">
              <TH>Model</TH>
              <TH className="text-right">MAE</TH>
              <TH className="text-right">RMSE</TH>
              <TH className="text-right">MAPE</TH>
              <TH className="text-right">sMAPE</TH>
              <TH>Fitted parameters</TH>
            </TR>
          </THead>
          <TBody>
            {run.models.map((m) => (
              <TR key={m.model} className={m.selected ? "bg-brand-50 font-medium" : undefined}>
                <TD>
                  <span className="inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: MODEL_COLORS[m.model] }} />{" "}
                  {m.label} {m.selected && <Badge tone="green">Selected</Badge>}
                  {!m.available && <span className="ml-2 text-xs font-normal text-stone-500">unavailable: {m.note ?? "not enough data"}</span>}
                </TD>
                <TD className="text-right tabular-nums">{n1(m.mae)}</TD>
                <TD className="text-right tabular-nums">{n1(m.rmse)}</TD>
                <TD className="text-right tabular-nums">{pct(m.mape)}</TD>
                <TD className="text-right tabular-nums">{pct(m.smape)}</TD>
                <TD className="max-w-xs text-xs font-normal text-stone-600">{m.available ? paramSummary(m) : "-"}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
        <CardBody>
          <BarChart
            ariaLabel="RMSE by model"
            height={200}
            bars={run.models
              .filter((m) => m.rmse !== null)
              .map((m) => ({ label: m.model === "holt_winters" ? "Holt-W." : m.model.toUpperCase(), value: m.rmse as number, color: MODEL_COLORS[m.model], highlight: m.selected, title: `${m.label}: RMSE ${n1(m.rmse)}` }))}
          />
          <p className="mt-1 text-center text-xs text-stone-500">RMSE per model (lower is better)</p>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Forecast by month" />
        <Table>
          <THead>
            <TR className="hover:bg-transparent">
              <TH>Month</TH>
              <TH className="text-right">Selected ({MODEL_LABELS[sel.model]})</TH>
              {others.filter((m) => !m.selected).map((m) => (
                <TH key={m.model} className="text-right">{m.model === "holt_winters" ? "Holt-Winters" : m.model.toUpperCase()}</TH>
              ))}
            </TR>
          </THead>
          <TBody>
            {run.futureMonths.map((mo, i) => (
              <TR key={mo}>
                <TD>{monthLabel(mo)}</TD>
                <TD className="text-right font-semibold tabular-nums">{n1(fc[i])}</TD>
                {others.filter((m) => !m.selected).map((m) => (
                  <TD key={m.model} className="text-right tabular-nums text-stone-600">{n1(m.forecast![i])}</TD>
                ))}
              </TR>
            ))}
            <TR className="bg-stone-50 font-semibold hover:bg-stone-50">
              <TD>Total</TD>
              <TD className="text-right tabular-nums">{n1(total)}</TD>
              {others.filter((m) => !m.selected).map((m) => (
                <TD key={m.model} className="text-right tabular-nums">{n1(m.forecast!.reduce((a, b) => a + b, 0))}</TD>
              ))}
            </TR>
          </TBody>
        </Table>
      </Card>

      <Card>
        <CardHeader title="Seasonal pattern: average units per calendar month" />
        <CardBody>
          <BarChart
            ariaLabel="Average units sold per calendar month"
            bars={profile.map((p) => ({ label: p.label, value: p.avg, color: SEASON_COLORS[p.season], title: `${p.label} (${p.season}): average ${n1(p.avg)} over ${p.occurrences} year(s)` }))}
            legend={[
              { label: "Kharif (Jun-Oct)", color: SEASON_COLORS.Kharif },
              { label: "Rabi (Nov-Mar)", color: SEASON_COLORS.Rabi },
              { label: "Zaid (Apr-May)", color: SEASON_COLORS.Zaid },
            ]}
          />
        </CardBody>
      </Card>

      {ho.actual.length > 0 && hoPred && (
        <Card>
          <CardHeader title={`Actual vs predicted: last ${ho.actual.length} months (hold-out, not seen by the model)`} />
          <CardBody>
            <LineChart
              ariaLabel="Actual versus predicted units in the hold-out window"
              height={240}
              labels={ho.months.map(monthShort)}
              series={[
                { name: "Actual", color: "#36702b", values: ho.actual, markers: true },
                { name: `Predicted (${MODEL_LABELS[sel.model]})`, color: "#a8793f", values: hoPred, dashed: true, markers: true },
              ]}
            />
          </CardBody>
          <Table>
            <THead>
              <TR className="hover:bg-transparent">
                <TH>Month</TH>
                <TH className="text-right">Actual</TH>
                <TH className="text-right">Predicted</TH>
                <TH className="text-right">Error</TH>
                {others.filter((m) => !m.selected && m.holdout).map((m) => (
                  <TH key={m.model} className="text-right">{m.model === "holt_winters" ? "Holt-Winters" : m.model.toUpperCase()}</TH>
                ))}
              </TR>
            </THead>
            <TBody>
              {ho.months.map((mo, i) => (
                <TR key={mo}>
                  <TD>{monthLabel(mo)}</TD>
                  <TD className="text-right tabular-nums">{n1(ho.actual[i])}</TD>
                  <TD className="text-right tabular-nums">{n1(hoPred[i])}</TD>
                  <TD className="text-right tabular-nums">{n1(hoPred[i] - ho.actual[i])}</TD>
                  {others.filter((m) => !m.selected && m.holdout).map((m) => (
                    <TD key={m.model} className="text-right tabular-nums text-stone-600">{n1(m.holdout![i])}</TD>
                  ))}
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      )}

      <Card>
        <CardHeader title="Sales breakdown (units, history to last complete month)" />
        <div className="flex flex-wrap gap-1 border-b border-stone-100 px-5 py-2">
          {TABS.map((t) => (
            <Link
              key={t.key}
              href={tabHref(t.key)}
              scroll={false}
              className={`rounded-full px-3 py-1 text-sm ${tab === t.key ? "bg-brand-600 text-white" : "text-stone-600 hover:bg-stone-100"}`}
            >
              {t.label}
            </Link>
          ))}
        </div>
        <BreakdownTable tab={tab} b={breakdowns} />
      </Card>

      <p className="text-xs text-stone-500">
        {run.runId ? `Saved run #${run.runId}${run.runAt ? ` on ${formatDateTime(run.runAt)}` : ""}${run.runByName ? ` by ${run.runByName}` : ""}. ` : ""}
        Models are simplified from-scratch implementations (not statsmodels); ARIMA/SARIMA are fitted by conditional sum of squares.
      </p>
    </div>
  );
}

function DimensionTable({ rows, label, labelFn }: { rows: DimensionRow[]; label: string; labelFn?: (s: string) => string }) {
  return (
    <Table>
      <THead>
        <TR className="hover:bg-transparent">
          <TH>{label}</TH>
          <TH className="text-right">Units</TH>
          <TH className="text-right">Share</TH>
          <TH className="text-right">Revenue (taxable)</TH>
        </TR>
      </THead>
      <TBody>
        {rows.length === 0 && <EmptyRow cols={4} />}
        {rows.map((r) => (
          <TR key={r.label}>
            <TD>{labelFn ? labelFn(r.label) : r.label}</TD>
            <TD className="text-right tabular-nums">{formatNumber(r.units)}</TD>
            <TD className="text-right tabular-nums">{formatNumber(r.share * 100, 1)}%</TD>
            <TD className="text-right tabular-nums">{formatINR(r.revenue)}</TD>
          </TR>
        ))}
      </TBody>
    </Table>
  );
}

function BreakdownTable({ tab, b }: { tab: string; b: Breakdowns }) {
  if (tab === "season") {
    return (
      <Table>
        <THead>
          <TR className="hover:bg-transparent">
            <TH>Season</TH>
            <TH>Months</TH>
            <TH className="text-right">Total units</TH>
            <TH className="text-right">Avg units / month</TH>
            <TH className="text-right">Share</TH>
          </TR>
        </THead>
        <TBody>
          {b.bySeason.map((s) => (
            <TR key={s.season}>
              <TD><span className="mr-2 inline-block h-2.5 w-2.5 rounded-full" style={{ background: SEASON_COLORS[s.season] }} />{s.season}</TD>
              <TD>{s.months}</TD>
              <TD className="text-right tabular-nums">{formatNumber(s.total)}</TD>
              <TD className="text-right tabular-nums">{n1(s.avgPerMonth)}</TD>
              <TD className="text-right tabular-nums">{formatNumber(s.share * 100, 1)}%</TD>
            </TR>
          ))}
        </TBody>
      </Table>
    );
  }
  if (tab === "year") {
    return (
      <Table>
        <THead>
          <TR className="hover:bg-transparent">
            <TH>Year</TH>
            <TH className="text-right">Months of data</TH>
            <TH className="text-right">Total units</TH>
            <TH className="text-right">Avg units / month</TH>
          </TR>
        </THead>
        <TBody>
          {b.byYear.length === 0 && <EmptyRow cols={4} />}
          {b.byYear.map((y) => (
            <TR key={y.year}>
              <TD>{y.year}</TD>
              <TD className="text-right tabular-nums">{y.months}</TD>
              <TD className="text-right tabular-nums">{formatNumber(y.total)}</TD>
              <TD className="text-right tabular-nums">{n1(y.avgPerMonth)}</TD>
            </TR>
          ))}
        </TBody>
      </Table>
    );
  }
  if (tab === "region") return <DimensionTable rows={b.byRegion} label="Region (district)" />;
  if (tab === "segment") return <DimensionTable rows={b.bySegment} label="Customer segment" labelFn={(s) => SEGMENT_LABELS[s] ?? s} />;
  return (
    <Table>
      <THead>
        <TR className="hover:bg-transparent">
          <TH>Month</TH>
          <TH>Season</TH>
          <TH className="text-right">Total units</TH>
          <TH className="text-right">Years of data</TH>
          <TH className="text-right">Avg units</TH>
        </TR>
      </THead>
      <TBody>
        {b.byMonth.map((m) => (
          <TR key={m.month}>
            <TD>{m.label}</TD>
            <TD>{m.season}</TD>
            <TD className="text-right tabular-nums">{formatNumber(m.total)}</TD>
            <TD className="text-right tabular-nums">{m.occurrences}</TD>
            <TD className="text-right tabular-nums">{n1(m.avg)}</TD>
          </TR>
        ))}
      </TBody>
    </Table>
  );
}
