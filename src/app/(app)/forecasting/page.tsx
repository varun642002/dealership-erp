import Link from "next/link";
import { History, LineChart, TrendingUp } from "lucide-react";
import { ForecastControls } from "@/components/forecasting/ForecastControls";
import { ForecastView, TABS, type ViewRun } from "@/components/forecasting/ForecastView";
import { Badge, ButtonLink, Card, CardHeader, EmptyRow, EmptyState, PageHeader, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { requirePerm } from "@/lib/auth";
import { formatDateTime } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { getBreakdowns, getScopeName, listCategories, listProducts, type ScopeType } from "@/lib/forecasting/data";
import { MODEL_LABELS } from "@/lib/forecasting/models";
import { monthLabel } from "@/lib/forecasting/months";
import { clampHorizon } from "@/lib/forecasting/run";
import { latestRunId, listForecastRuns, loadForecastRun } from "@/lib/forecasting/store";
import { cachedForecast } from "@/lib/forecasting/summary";
import { can } from "@/lib/permissions";

export const metadata = { title: "Demand forecasting" };

type SP = { s?: string; h?: string; run?: string; tab?: string };

function parseSel(s: string | undefined): { scope: ScopeType; id: number } | null {
  const m = /^(category|product):(\d+)$/.exec(s ?? "");
  return m ? { scope: m[1] as ScopeType, id: Number(m[2]) } : null;
}

export default async function ForecastingPage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requirePerm("forecast.view");
  const canRun = can(user.role, "forecast.run");
  const sp = await searchParams;
  const db = getDb();

  const categories = listCategories(db);
  const products = listProducts(db);

  let saved = sp.run && /^\d+$/.test(sp.run) ? loadForecastRun(db, Number(sp.run)) : null;
  let sel = saved ? { scope: saved.scope, id: saved.id } : parseSel(sp.s);
  if (sel && !getScopeName(db, sel.scope, sel.id)) sel = null;
  if (!sel) {
    const def = categories.find((c) => c.name === "Tractors") ?? categories[0];
    sel = def ? { scope: "category", id: def.id } : null;
  }
  const horizon = saved ? saved.horizon : clampHorizon(Number(sp.h) || 6);

  let view: ViewRun | null = saved;
  let preview = false;
  if (sel && !view) {
    const runId = latestRunId(db, sel.scope, sel.id, horizon);
    saved = runId ? loadForecastRun(db, runId) : null;
    view = saved;
    if (!view && canRun) {
      view = { ...cachedForecast(db, { scope: sel.scope, id: sel.id, horizon }) };
      preview = true;
    }
  }
  const effHorizon = view?.horizon ?? horizon;
  const tab = TABS.some((t) => t.key === sp.tab) ? (sp.tab as string) : "month";
  const breakdowns = sel && view ? getBreakdowns(db, sel, { endMonth: view.trainEndMonth }) : null;
  const runs = listForecastRuns(db, { limit: 12 });

  const base = sel ? `s=${sel.scope}:${sel.id}&h=${effHorizon}${view?.runId ? `&run=${view.runId}` : ""}` : "";

  return (
    <>
      <PageHeader
        title="Demand forecasting"
        description="Forecast monthly unit sales per machinery category or product from invoice history. Five models are compared on held-out months and the best one is used."
        icon={<TrendingUp />}
        actions={<ButtonLink href="/reports/forecast" variant="secondary">Category summary report</ButtonLink>}
      />
      <Card className="z-10 mb-6 lg:sticky lg:top-[68px]">
        <div className="p-4">
          {sel && (
            <ForecastControls
              key={`${sel.scope}:${sel.id}:${effHorizon}:${view?.runId ?? 0}`}
              categories={categories}
              products={products}
              scope={sel.scope}
              id={sel.id}
              horizon={effHorizon}
              canRun={canRun}
            />
          )}
          {!canRun && (
            <p className="mt-3 text-small text-muted">Your role can view saved forecasts. Running a new forecast needs the Dealer, Administrator or Inventory role.</p>
          )}
        </div>
      </Card>

      {view && breakdowns ? (
        <ForecastView run={view} preview={preview} breakdowns={breakdowns} tab={tab} tabHref={(k) => `/forecasting?${base}&tab=${k}`} />
      ) : (
        <Card>
          <EmptyState
            icon={<LineChart />}
            title="No saved forecast for this selection yet"
            description={canRun ? "Choose a category or product above and press Run forecast." : "Ask a manager or inventory user to run one."}
          />
        </Card>
      )}

      <Card className="mt-6 overflow-hidden">
        <CardHeader title="Past forecast runs" description="The 12 most recent runs. Open one to see its saved forecast." />
        <Table>
          <THead>
            <tr>
              <TH>Run</TH>
              <TH>For</TH>
              <TH numeric>Horizon</TH>
              <TH>History to</TH>
              <TH>Best model</TH>
              <TH>Run at</TH>
              <TH>By</TH>
            </tr>
          </THead>
          <TBody>
            {runs.length === 0 && <EmptyRow cols={7} icon={<History />} title="No forecast has been run yet">Runs you save will be listed here.</EmptyRow>}
            {runs.map((r) => (
              <TR key={r.id} className={view?.runId === r.id ? "bg-brand-50/70" : undefined}>
                <TD>
                  <Link className="font-medium text-brand-700 hover:underline" href={`/forecasting?s=${r.scope_type}:${r.scope_id}&h=${r.horizon_months}&run=${r.id}`}>
                    #{r.id}
                  </Link>
                </TD>
                <TD>
                  <span className="mr-2 font-medium text-ink">{r.scope_name ?? "(deleted)"}</span>
                  <Badge tone={r.scope_type === "category" ? "earth" : "blue"} dot={false} size="sm">{r.scope_type}</Badge>
                </TD>
                <TD numeric>{r.horizon_months} mo</TD>
                <TD>{r.train_end_month ? monthLabel(r.train_end_month) : "-"}</TD>
                <TD>{r.selected_model ? MODEL_LABELS[r.selected_model] : "-"}</TD>
                <TD className="whitespace-nowrap">{formatDateTime(r.run_at)}</TD>
                <TD>{r.run_by_name ?? "-"}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>
    </>
  );
}
