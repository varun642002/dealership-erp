/**
 * End-to-end forecast for one scope (a category or a product):
 *   1. pull the monthly unit-sales series (data.ts) up to the last complete month before `asOf`
 *   2. evaluate all five models by rolling-origin hold-out (evaluate.ts) and pick the lowest-RMSE model
 *   3. refit every model on the FULL history and forecast `horizon` months ahead (models.ts)
 * Pure with respect to the database (read-only); persistence lives in store.ts.
 */
import type { DB } from "@/lib/db";
import { getMonthlySeries, getScopeName, type ScopeType } from "./data.ts";
import { evaluateModels, selectBestModel, type EvaluationResult } from "./evaluate.ts";
import { MODEL_FITTERS, MODEL_IDS, MODEL_LABELS, type ModelId, type ModelParams } from "./models.ts";
import { addMonths, todayString } from "./months.ts";

export type RunInput = {
  scope: ScopeType;
  id: number;
  /** months ahead, 1..12 */
  horizon: number;
  /** "today"; the history ends at the last complete month before it. Default: today's date. */
  asOf?: string;
  /** explicit last history month (YYYY-MM), used when reloading a saved run */
  endMonth?: string;
};

export type ModelRow = {
  model: ModelId;
  label: string;
  available: boolean;
  note?: string;
  /** pooled rolling-origin hold-out metrics (MAPE/sMAPE in percent, null when undefined) */
  mae: number | null;
  rmse: number | null;
  mape: number | null;
  smape: number | null;
  /** forecast for the next `horizon` months from the model refitted on the full history (2 dp) */
  forecast: number[] | null;
  params: ModelParams;
  /** predictions for the final hold-out window (what the model would have said without seeing it) */
  holdout: number[] | null;
  selected: boolean;
};

export type ForecastRun = {
  scope: ScopeType;
  id: number;
  name: string | null;
  horizon: number;
  asOf: string;
  /** last month of history used for training, "YYYY-MM" */
  trainEndMonth: string;
  history: { months: string[]; values: number[] };
  futureMonths: string[];
  models: ModelRow[];
  selected: ModelId | null;
  /** forecast of the selected model (2 dp); empty when nothing could be fitted */
  forecast: number[];
  holdout: { months: string[]; actual: number[] };
  cv: { testSize: number; folds: number };
  warning?: string;
};

/** Minimum months of history needed to produce a forecast at all. */
export const MIN_HISTORY = 12;

const r2 = (v: number) => Math.round(v * 100) / 100;

export function clampHorizon(h: number): number {
  return Math.min(12, Math.max(1, Math.floor(Number.isFinite(h) ? h : 6)));
}

/** Same pipeline on a bare number[] series (no database). `months` labels the series. */
export function forecastSeries(months: string[], values: number[], horizonIn: number): Omit<ForecastRun, "scope" | "id" | "name" | "asOf"> {
  const horizon = clampHorizon(horizonIn);
  const trainEndMonth = months.length ? months[months.length - 1] : "";
  const futureMonths = trainEndMonth ? Array.from({ length: horizon }, (_, i) => addMonths(trainEndMonth, i + 1)) : [];
  const base = {
    horizon, trainEndMonth, history: { months, values }, futureMonths, models: [] as ModelRow[],
    selected: null as ModelId | null, forecast: [] as number[], holdout: { months: [] as string[], actual: [] as number[] },
    cv: { testSize: 0, folds: 0 },
  };
  if (values.length < MIN_HISTORY) {
    return { ...base, warning: `Only ${values.length} month(s) of sales history; at least ${MIN_HISTORY} are needed to forecast.` };
  }

  const ev: EvaluationResult = evaluateModels(values);
  const rows: ModelRow[] = MODEL_IDS.map((model) => {
    const e = ev.rows.find((r) => r.model === model)!;
    let forecast: number[] | null = null;
    let params: ModelParams = {};
    let note = e.note;
    try {
      const fit = MODEL_FITTERS[model](values, horizon);
      forecast = fit.forecast.map(r2);
      params = fit.params;
    } catch (err) {
      note = note ?? (err instanceof Error ? err.message : "could not be fitted");
    }
    return {
      model,
      label: MODEL_LABELS[model],
      available: e.available && forecast !== null,
      note,
      mae: e.metrics?.mae ?? null,
      rmse: e.metrics?.rmse ?? null,
      mape: e.metrics?.mape ?? null,
      smape: e.metrics?.smape ?? null,
      forecast,
      params,
      holdout: e.holdout ? e.holdout.map(r2) : null,
      selected: false,
    };
  });

  const selected = selectBestModel(rows.map((r) => ({ model: r.model, available: r.available, metrics: r.rmse === null || r.mae === null ? null : { mae: r.mae, rmse: r.rmse, mape: r.mape, smape: r.smape, n: 0, mapeSkipped: 0 } })));
  if (selected) rows.find((r) => r.model === selected)!.selected = true;
  const chosen = rows.find((r) => r.selected);
  const testSize = ev.testSize;
  return {
    ...base,
    models: rows,
    selected,
    forecast: chosen?.forecast ?? [],
    holdout: { months: months.slice(values.length - testSize), actual: ev.holdoutActual },
    cv: { testSize, folds: ev.folds },
    warning: selected ? undefined : "No model could be evaluated for this series.",
  };
}

export function runForecast(db: DB, input: RunInput): ForecastRun {
  const asOf = input.asOf ?? todayString();
  const series = getMonthlySeries(db, { scope: input.scope, id: input.id }, { asOf, endMonth: input.endMonth });
  const core = forecastSeries(series.months, series.values, input.horizon);
  return {
    scope: input.scope,
    id: input.id,
    name: getScopeName(db, input.scope, input.id),
    asOf,
    ...core,
    trainEndMonth: core.trainEndMonth || series.endMonth,
    futureMonths: core.futureMonths.length ? core.futureMonths : Array.from({ length: core.horizon }, (_, i) => addMonths(series.endMonth, i + 1)),
  };
}
