/**
 * Cached forecasts and the all-category summary used by /reports/forecast and by the reorder module.
 * Running the full five-model evaluation takes ~0.2-0.4 s per series, so results are memoised in-process,
 * keyed by (scope, horizon, asOf, data version). The data version changes whenever invoices/invoice_items change,
 * so a stale forecast is never served after a sale is recorded or cancelled.
 */
import type { DB } from "@/lib/db";
import { listCategories, type ScopeType } from "./data.ts";
import { MODEL_LABELS, type ModelId } from "./models.ts";
import { todayString } from "./months.ts";
import { runForecast, type ForecastRun } from "./run.ts";

const g = globalThis as unknown as { __erpForecastMemo?: Map<string, ForecastRun> };
const memo: Map<string, ForecastRun> = (g.__erpForecastMemo ??= new Map());

/** Cheap fingerprint of the sales data. */
export function salesDataVersion(db: DB): string {
  const r = db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM invoices) AS a, (SELECT COALESCE(MAX(id), 0) FROM invoices) AS b,
              (SELECT COUNT(*) FROM invoices WHERE status = 'cancelled') AS c, (SELECT COUNT(*) FROM invoice_items) AS d,
              (SELECT COALESCE(MAX(id), 0) FROM invoice_items) AS e, (SELECT COALESCE(SUM(total), 0) FROM invoices) AS f`,
    )
    .get() as Record<string, number>;
  return `${r.a}.${r.b}.${r.c}.${r.d}.${r.e}.${r.f}`;
}

/** runForecast() with in-process memoisation (not persisted). */
export function cachedForecast(db: DB, input: { scope: ScopeType; id: number; horizon: number; asOf?: string }): ForecastRun {
  const asOf = input.asOf ?? todayString();
  const key = `${input.scope}:${input.id}:${input.horizon}:${asOf}:${salesDataVersion(db)}`;
  const hit = memo.get(key);
  if (hit) return hit;
  const run = runForecast(db, { ...input, asOf });
  if (memo.size > 400) memo.clear();
  memo.set(key, run);
  return run;
}

export type CategoryForecastRow = {
  categoryId: number;
  category: string;
  kind: string;
  historyMonths: number;
  /** units sold in the last 12 months of history */
  last12: number;
  months: string[];
  forecast: number[];
  total: number;
  model: ModelId | null;
  modelLabel: string;
  mae: number | null;
  rmse: number | null;
  mape: number | null;
  warning?: string;
};

/** One row per category: next `horizon` months from the best model, with its hold-out error metrics. */
export function getCategoryForecasts(db: DB, o: { asOf?: string; horizon?: number } = {}): CategoryForecastRow[] {
  const horizon = o.horizon ?? 3;
  return listCategories(db).map((c) => {
    const run = cachedForecast(db, { scope: "category", id: c.id, horizon, asOf: o.asOf });
    const sel = run.models.find((m) => m.selected);
    return {
      categoryId: c.id,
      category: c.name,
      kind: c.group ?? "",
      historyMonths: run.history.values.length,
      last12: run.history.values.slice(-12).reduce((a, b) => a + b, 0),
      months: run.futureMonths,
      forecast: run.forecast,
      total: run.forecast.reduce((a, b) => a + b, 0),
      model: run.selected,
      modelLabel: run.selected ? MODEL_LABELS[run.selected] : "-",
      mae: sel?.mae ?? null,
      rmse: sel?.rmse ?? null,
      mape: sel?.mape ?? null,
      warning: run.warning,
    };
  });
}
