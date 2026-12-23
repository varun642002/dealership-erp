import Link from "next/link";
import { CalendarDays, History, Layers, LineChart as LineChartIcon, Trophy } from "lucide-react";
import { Alert, Badge, Card, CardBody, CardFooter, EmptyRow, EmptyState, StatCard, Table, TBody, TD, TH, THead, TR, tabClass } from "@/components/ui";
import type { Breakdowns, DimensionRow } from "@/lib/forecasting/data";
import { MODEL_LABELS } from "@/lib/forecasting/models";
import { monthLabel, monthShort, type Season } from "@/lib/forecasting/months";
import type { ForecastRun, ModelRow } from "@/lib/forecasting/run";
import { formatDateTime } from "@/lib/dates";
import { formatINR, formatNumber } from "@/lib/money";
import { BarChart, type BarShade } from "./BarChart";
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
const signed = (v: number) => (v > 0 ? `+${n1(v)}` : n1(v));
const pct = (v: number | null | undefined) => (v === null || v === undefined || !Number.isFinite(v) ? "n/a" : `${formatNumber(v, 1)}%`);
const shortModel = (m: { model: string }) => (m.model === "holt_winters" ? "Holt-Winters" : m.model.toUpperCase());

function paramSummary(m: ModelRow): string {
  const skip = new Set(["sse", "aicc", "seasonal", "p", "d", "q", "P", "D", "Q", "period", "order", "seasonalOrder", "fallback"]);
  const parts: string[] = [];
  if (m.params.order) parts.push(`order ${m.params.order}${m.params.seasonalOrder ? m.params.seasonalOrder : ""}`);
  if (m.params.fallback) parts.push(`fell back to ${m.params.fallback} (< 24 months)`);
  for (const [k, v] of Object.entries(m.params)) if (!skip.has(k)) parts.push(`${k}=${typeof v === "number" ? v : String(v)}`);
  return parts.join(", ") || "-";
}

export type ViewRun = ForecastRun & { runId?: number; runAt?: string; runByName?: string | null };

/** Value with a tiny bar underneath. Bars are relative to the worst model, so a shorter bar is a smaller error. */
function ErrorCell({ text, value, max, best }: { text: string; value: number | null; max: number; best: boolean }) {
  const w = value !== null && Number.isFinite(value) && max > 0 ? Math.max(4, Math.min(100, (value / max) * 100)) : 0;
  return (
    <TD numeric>
      <div className="flex flex-col items-end gap-1">
        <span className={best ? "font-semibold text-ink" : undefined}>{text}</span>
        <span aria-hidden className="block h-1 w-16 overflow-hidden rounded-full bg-stone-100">
          {w > 0 && <span className={`block h-full rounded-full ${best ? "bg-brand-500" : "bg-stone-300"}`} style={{ width: `${w}%` }} />}
        </span>
      </div>
    </TD>
  );
}

function ShareCell({ share }: { share: number }) {
  return (
    <TD numeric>
      <div className="flex items-center justify-end gap-2">
        <span>{formatNumber(share * 100, 1)}%</span>
        <span aria-hidden className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-stone-100 sm:block">
          <span className="block h-full rounded-full bg-brand-500" style={{ width: `${Math.min(100, Math.max(0, share * 100))}%` }} />
        </span>
      </div>
    </TD>
  );
}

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
        <EmptyState
          icon={<LineChartIcon />}
          title="No forecast for this selection"
          description={run.warning ?? "There is no sales history to forecast from yet. Pick another category or product, or record invoices first."}
        />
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

  const BIG = 1e12;
  const ranked = [...run.models].sort(
    (a, b) => (a.selected ? -1 : b.selected ? 1 : 0) || Number(b.available) - Number(a.available) || (a.rmse ?? BIG) - (b.rmse ?? BIG) || (a.mae ?? BIG) - (b.mae ?? BIG),
  );
  const maxOf = (pick: (m: ModelRow) => number | null) => Math.max(0, ...run.models.map((m) => pick(m)).filter((v): v is number => v !== null && Number.isFinite(v)));
  const maxMae = maxOf((m) => m.mae);
  const maxRmse = maxOf((m) => m.rmse);
  const maxMape = maxOf((m) => m.mape);
  const minOf = (pick: (m: ModelRow) => number | null) => Math.min(...run.models.filter((m) => m.available).map((m) => pick(m)).filter((v): v is number => v !== null && Number.isFinite(v)));
  const bestMae = minOf((m) => m.mae);
  const bestRmse = minOf((m) => m.rmse);
  const bestMape = minOf((m) => m.mape);

  const shade: BarShade[] = [];
  const spans: { from: number; to: number; season: Season }[] = [];
  profile.forEach((p, i) => {
    const last = spans[spans.length - 1];
    if (last && last.season === p.season && last.to === i - 1) last.to = i;
    else spans.push({ from: i, to: i, season: p.season });
  });
  for (const s of spans) shade.push({ from: s.from, to: s.to, color: SEASON_COLORS[s.season], label: s.to > s.from ? s.season : undefined });
  const peak = profile.reduce<(typeof profile)[number] | null>((best, p) => (!best || p.avg > best.avg ? p : best), null);

  return (
    <div className="space-y-5">
      {preview && (
        <Alert tone="warning" title="Preview only">
          This forecast has not been saved. Press &quot;Run forecast&quot; to store it in the run history.
        </Alert>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={<Trophy />} iconTone="success" label="Best model" value={<span className="text-lg">{MODEL_LABELS[sel.model]}</span>} hint={`RMSE ${n1(sel.rmse)} units / month`} />
        <StatCard icon={<CalendarDays />} iconTone="info" label="Next month" value={n1(fc[0])} hint={`${monthLabel(run.futureMonths[0])}, units`} />
        <StatCard icon={<Layers />} iconTone="earth" label={`Next ${run.horizon} month${run.horizon > 1 ? "s" : ""}`} value={n1(total)} hint="total units" />
        <StatCard icon={<History />} iconTone="neutral" label="History used" value={`${nh} months`} hint={`${monthLabel(hist.months[0])} to ${monthLabel(hist.months[nh - 1])}`} />
      </div>

      <Card
        title="Sales history and forecast"
        description={`Units per month. The solid line is actual sales; the dashed line is the ${MODEL_LABELS[sel.model]} forecast with a soft range around it.`}
        actions={preview ? <Badge tone="warning">Preview</Badge> : run.runId ? <Badge tone="neutral">Run #{run.runId}</Badge> : undefined}
      >
        <LineChart
          ariaLabel="Monthly units sold with forecast"
          height={340}
          labels={labels}
          forecastFrom={nh}
          series={[
            { name: "Actual units", color: "#127a4b", values: actualSeries },
            { name: `Forecast (${MODEL_LABELS[sel.model]})`, color: "#a8793f", values: fcSeries, dashed: true, markers: false, width: 2.5 },
          ]}
          band={{ lower, upper, color: "#a8793f", label: `Forecast +/- RMSE (${n1(rmse)}); indicative, not a confidence interval` }}
        />
      </Card>

      <Card className="overflow-hidden">
        <div className="border-b border-line-soft px-5 py-3.5">
          <h2 className="text-section text-ink">Model comparison</h2>
          <p className="mt-0.5 max-w-4xl text-small text-muted">
            Each model is trained on earlier months only and tested on the next {run.cv.testSize} months
            {run.cv.folds > 1 ? `, repeated for ${run.cv.folds} rolling origins` : ""}; errors are pooled. The lowest RMSE wins (ties: MAE). Shorter bars mean smaller errors. MAPE ignores
            months with zero sales; sMAPE counts them.
          </p>
        </div>
        <Table>
          <THead>
            <tr>
              <TH className="w-12">Rank</TH>
              <TH>Model</TH>
              <TH numeric>MAE</TH>
              <TH numeric>RMSE</TH>
              <TH numeric>MAPE</TH>
              <TH numeric>sMAPE</TH>
              <TH>Fitted parameters</TH>
            </tr>
          </THead>
          <TBody>
            {ranked.map((m, idx) => (
              <TR key={m.model} className={m.selected ? "bg-brand-50/70" : undefined}>
                <TD className={`tabular-nums text-muted ${m.selected ? "shadow-[inset_3px_0_0_0_#127a4b]" : ""}`}>{m.available && m.rmse !== null ? idx + 1 : "-"}</TD>
                <TD>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span aria-hidden className="inline-block size-2.5 shrink-0 rounded-full" style={{ background: MODEL_COLORS[m.model] }} />
                    <span className={m.selected ? "font-semibold text-ink" : "font-medium text-ink"}>{m.label}</span>
                    {m.selected && (
                      <Badge tone="success" size="sm">
                        Best model
                      </Badge>
                    )}
                  </div>
                  {!m.available && <div className="mt-0.5 text-small text-muted">Unavailable: {m.note ?? "not enough data"}</div>}
                </TD>
                <ErrorCell text={n1(m.mae)} value={m.mae} max={maxMae} best={m.available && m.mae === bestMae} />
                <ErrorCell text={n1(m.rmse)} value={m.rmse} max={maxRmse} best={m.available && m.rmse === bestRmse} />
                <ErrorCell text={pct(m.mape)} value={m.mape} max={maxMape} best={m.available && m.mape === bestMape} />
                <TD numeric>{pct(m.smape)}</TD>
                <TD className="min-w-48 max-w-xs text-small text-muted">{m.available ? paramSummary(m) : "-"}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>

      <Card className="overflow-hidden">
        <div className="border-b border-line-soft px-5 py-3.5">
          <h2 className="text-section text-ink">Forecast by month</h2>
          <p className="mt-0.5 text-small text-muted">Units per month from the selected model, with the other models for comparison.</p>
        </div>
        <Table>
          <THead>
            <tr>
              <TH>Month</TH>
              <TH numeric>Selected ({MODEL_LABELS[sel.model]})</TH>
              {others.filter((m) => !m.selected).map((m) => (
                <TH key={m.model} numeric>
                  {shortModel(m)}
                </TH>
              ))}
            </tr>
          </THead>
          <TBody>
            {run.futureMonths.map((mo, i) => (
              <TR key={mo}>
                <TD>{monthLabel(mo)}</TD>
                <TD numeric className="font-semibold text-ink">
                  {n1(fc[i])}
                </TD>
                {others.filter((m) => !m.selected).map((m) => (
                  <TD key={m.model} numeric className="text-muted">
                    {n1(m.forecast![i])}
                  </TD>
                ))}
              </TR>
            ))}
            <TR className="bg-surface-2 font-semibold">
              <TD>Total</TD>
              <TD numeric>{n1(total)}</TD>
              {others.filter((m) => !m.selected).map((m) => (
                <TD key={m.model} numeric>
                  {n1(m.forecast!.reduce((a, b) => a + b, 0))}
                </TD>
              ))}
            </TR>
          </TBody>
        </Table>
      </Card>

      <Card
        title="Seasonal pattern"
        description={`Average units per calendar month across all years of history.${peak ? ` Busiest month: ${peak.label} (${n1(peak.avg)} units on average).` : ""}`}
      >
        <BarChart
          ariaLabel="Average units sold per calendar month"
          shade={shade}
          bars={profile.map((p) => ({ label: p.label, value: p.avg, color: SEASON_COLORS[p.season], title: `${p.label} (${p.season}): average ${n1(p.avg)} over ${p.occurrences} year(s)` }))}
          legend={[
            { label: "Kharif (Jun-Oct)", color: SEASON_COLORS.Kharif },
            { label: "Rabi (Nov-Mar)", color: SEASON_COLORS.Rabi },
            { label: "Zaid (Apr-May)", color: SEASON_COLORS.Zaid },
          ]}
        />
      </Card>

      {ho.actual.length > 0 && hoPred && (
        <Card className="overflow-hidden">
          <div className="border-b border-line-soft px-5 py-3.5">
            <h2 className="text-section text-ink">Actual vs predicted</h2>
            <p className="mt-0.5 text-small text-muted">The last {ho.actual.length} months were held out: the model predicted them without seeing them.</p>
          </div>
          <CardBody>
            <LineChart
              ariaLabel="Actual versus predicted units in the hold-out window"
              height={240}
              labels={ho.months.map(monthShort)}
              series={[
                { name: "Actual", color: "#127a4b", values: ho.actual, markers: true },
                { name: `Predicted (${MODEL_LABELS[sel.model]})`, color: "#a8793f", values: hoPred, dashed: true, markers: true },
              ]}
            />
          </CardBody>
          <Table dense>
            <THead>
              <tr>
                <TH>Month</TH>
                <TH numeric>Actual</TH>
                <TH numeric>Predicted</TH>
                <TH numeric>Error</TH>
                {others.filter((m) => !m.selected && m.holdout).map((m) => (
                  <TH key={m.model} numeric>
                    {shortModel(m)}
                  </TH>
                ))}
              </tr>
            </THead>
            <TBody>
              {ho.months.map((mo, i) => (
                <TR key={mo}>
                  <TD>{monthLabel(mo)}</TD>
                  <TD numeric>{n1(ho.actual[i])}</TD>
                  <TD numeric>{n1(hoPred[i])}</TD>
                  <TD numeric className={hoPred[i] - ho.actual[i] === 0 ? "text-muted" : hoPred[i] > ho.actual[i] ? "text-warning-ink" : "text-info-ink"}>
                    {signed(hoPred[i] - ho.actual[i])}
                  </TD>
                  {others.filter((m) => !m.selected && m.holdout).map((m) => (
                    <TD key={m.model} numeric className="text-muted">
                      {n1(m.holdout![i])}
                    </TD>
                  ))}
                </TR>
              ))}
            </TBody>
          </Table>
          <CardFooter>Error is predicted minus actual: positive means the model over-forecast.</CardFooter>
        </Card>
      )}

      <Card className="overflow-hidden">
        <div className="px-5 pt-3.5">
          <h2 className="text-section text-ink">Sales breakdown</h2>
          <p className="mt-0.5 text-small text-muted">Units sold from invoices, history up to the last complete month.</p>
        </div>
        <nav aria-label="Breakdown" className="mt-2 flex gap-1 overflow-x-auto border-b border-line px-3">
          {TABS.map((t) => (
            <Link key={t.key} href={tabHref(t.key)} scroll={false} aria-current={tab === t.key ? "page" : undefined} className={tabClass(tab === t.key, "underline")}>
              {t.label}
            </Link>
          ))}
        </nav>
        <BreakdownTable tab={tab} b={breakdowns} />
      </Card>

      <p className="text-small text-muted">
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
        <tr>
          <TH>{label}</TH>
          <TH numeric>Units</TH>
          <TH numeric>Share</TH>
          <TH numeric>Revenue (taxable)</TH>
        </tr>
      </THead>
      <TBody>
        {rows.length === 0 && <EmptyRow cols={4} title="No sales in this breakdown">Nothing was invoiced for this selection in the history window.</EmptyRow>}
        {rows.map((r) => (
          <TR key={r.label}>
            <TD>{labelFn ? labelFn(r.label) : r.label}</TD>
            <TD numeric>{formatNumber(r.units)}</TD>
            <ShareCell share={r.share} />
            <TD numeric>{formatINR(r.revenue)}</TD>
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
          <tr>
            <TH>Season</TH>
            <TH>Months</TH>
            <TH numeric>Total units</TH>
            <TH numeric>Avg units / month</TH>
            <TH numeric>Share</TH>
          </tr>
        </THead>
        <TBody>
          {b.bySeason.map((s) => (
            <TR key={s.season}>
              <TD>
                <span aria-hidden className="mr-2 inline-block size-2.5 rounded-full align-middle" style={{ background: SEASON_COLORS[s.season] }} />
                {s.season}
              </TD>
              <TD>{s.months}</TD>
              <TD numeric>{formatNumber(s.total)}</TD>
              <TD numeric>{n1(s.avgPerMonth)}</TD>
              <ShareCell share={s.share} />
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
          <tr>
            <TH>Year</TH>
            <TH numeric>Months of data</TH>
            <TH numeric>Total units</TH>
            <TH numeric>Avg units / month</TH>
          </tr>
        </THead>
        <TBody>
          {b.byYear.length === 0 && <EmptyRow cols={4} title="No yearly totals">There is no sales history for this selection.</EmptyRow>}
          {b.byYear.map((y) => (
            <TR key={y.year}>
              <TD>{y.year}</TD>
              <TD numeric>{y.months}</TD>
              <TD numeric>{formatNumber(y.total)}</TD>
              <TD numeric>{n1(y.avgPerMonth)}</TD>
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
        <tr>
          <TH>Month</TH>
          <TH>Season</TH>
          <TH numeric>Total units</TH>
          <TH numeric>Years of data</TH>
          <TH numeric>Avg units</TH>
        </tr>
      </THead>
      <TBody>
        {b.byMonth.map((m) => (
          <TR key={m.month}>
            <TD>{m.label}</TD>
            <TD>
              <span aria-hidden className="mr-2 inline-block size-2 rounded-full align-middle" style={{ background: SEASON_COLORS[m.season] }} />
              {m.season}
            </TD>
            <TD numeric>{formatNumber(m.total)}</TD>
            <TD numeric>{m.occurrences}</TD>
            <TD numeric>{n1(m.avg)}</TD>
          </TR>
        ))}
      </TBody>
    </Table>
  );
}
