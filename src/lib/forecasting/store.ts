/**
 * Persistence of forecast runs (forecast_runs + forecast_results). Plain functions taking a DB handle; the server
 * action that calls saveForecastRun (inside defineAction's transaction) lives in app/(app)/forecasting/actions.ts.
 */
import type { DB } from "@/lib/db";
import { planFolds } from "./evaluate.ts";
import { getMonthlySeries, getScopeName, type ScopeType } from "./data.ts";
import { MODEL_IDS, MODEL_LABELS, type ModelId, type ModelParams } from "./models.ts";
import { addMonths } from "./months.ts";
import type { ForecastRun, ModelRow } from "./run.ts";

function rows<T>(db: DB, sql: string, ...params: (string | number | null)[]): T[] {
  return db.prepare(sql).all(...params).map((r) => ({ ...r })) as T[];
}

type StoredExtra = { params: ModelParams; holdout: number[] | null; smape: number | null; note?: string; available: boolean };

/** Insert the run and one result row per model. Returns the new forecast_runs id. Call inside a transaction. */
export function saveForecastRun(db: DB, run: ForecastRun, userId: number | null): number {
  const ins = db
    .prepare("INSERT INTO forecast_runs(scope_type, scope_id, horizon_months, selected_model, run_by, train_end_month) VALUES(?,?,?,?,?,?)")
    .run(run.scope, run.id, run.horizon, run.selected, userId, run.trainEndMonth);
  const runId = Number(ins.lastInsertRowid);
  const stmt = db.prepare(
    "INSERT INTO forecast_results(run_id, model, mae, rmse, mape, is_selected, forecast_json, params_json) VALUES(?,?,?,?,?,?,?,?)",
  );
  for (const m of run.models) {
    const extra: StoredExtra = { params: m.params, holdout: m.holdout, smape: m.smape, note: m.note, available: m.available };
    stmt.run(
      runId, m.model, m.mae, m.rmse, m.mape, m.selected ? 1 : 0,
      m.forecast ? JSON.stringify(m.forecast) : null,
      JSON.stringify(extra),
    );
  }
  return runId;
}

export type SavedRunMeta = { runId: number; runAt: string; runByName: string | null };

type RunRow = {
  id: number; scope_type: ScopeType; scope_id: number; horizon_months: number; selected_model: ModelId | null;
  run_at: string; run_by: number | null; train_end_month: string | null; run_by_name: string | null;
};
type ResultRow = {
  model: ModelId; mae: number | null; rmse: number | null; mape: number | null; is_selected: number;
  forecast_json: string | null; params_json: string | null;
};

/** Rebuild a saved run (history is re-read from invoices up to the stored training end month). */
export function loadForecastRun(db: DB, runId: number): (ForecastRun & SavedRunMeta) | null {
  const r = rows<RunRow>(
    db,
    `SELECT r.*, u.name AS run_by_name FROM forecast_runs r LEFT JOIN users u ON u.id = r.run_by WHERE r.id = ?`,
    runId,
  )[0];
  if (!r || !r.train_end_month) return null;
  const results = rows<ResultRow>(db, "SELECT * FROM forecast_results WHERE run_id = ?", runId);
  const series = getMonthlySeries(db, { scope: r.scope_type, id: r.scope_id }, { endMonth: r.train_end_month });

  const models: ModelRow[] = MODEL_IDS.map((model): ModelRow => {
    const x = results.find((q) => q.model === model);
    const extra: StoredExtra | null = x?.params_json ? JSON.parse(x.params_json) : null;
    return {
      model,
      label: MODEL_LABELS[model],
      available: extra?.available ?? false,
      note: extra?.note,
      mae: x?.mae ?? null,
      rmse: x?.rmse ?? null,
      mape: x?.mape ?? null,
      smape: extra?.smape ?? null,
      forecast: x?.forecast_json ? (JSON.parse(x.forecast_json) as number[]) : null,
      params: extra?.params ?? {},
      holdout: extra?.holdout ?? null,
      selected: x?.is_selected === 1,
    };
  });
  const chosen = models.find((m) => m.selected);
  const testSize = chosen?.holdout?.length ?? models.find((m) => m.holdout)?.holdout?.length ?? 0;
  const n = series.values.length;
  return {
    scope: r.scope_type,
    id: r.scope_id,
    name: getScopeName(db, r.scope_type, r.scope_id),
    horizon: r.horizon_months,
    asOf: `${addMonths(r.train_end_month, 1)}-01`,
    trainEndMonth: r.train_end_month,
    history: { months: series.months, values: series.values },
    futureMonths: Array.from({ length: r.horizon_months }, (_, i) => addMonths(r.train_end_month!, i + 1)),
    models,
    selected: r.selected_model,
    forecast: chosen?.forecast ?? [],
    holdout: { months: series.months.slice(n - testSize), actual: series.values.slice(n - testSize) },
    cv: { testSize, folds: planFolds(n).length },
    runId: r.id,
    runAt: r.run_at,
    runByName: r.run_by_name,
  };
}

export type RunListRow = {
  id: number; scope_type: ScopeType; scope_id: number; scope_name: string | null; horizon_months: number;
  selected_model: ModelId | null; run_at: string; run_by_name: string | null; train_end_month: string | null;
};

export function listForecastRuns(db: DB, opts: { limit?: number } = {}): RunListRow[] {
  return rows<RunListRow>(
    db,
    `SELECT r.id, r.scope_type, r.scope_id, r.horizon_months, r.selected_model, r.run_at, r.train_end_month,
            CASE r.scope_type WHEN 'category' THEN c.name ELSE p.name END AS scope_name, u.name AS run_by_name
     FROM forecast_runs r
     LEFT JOIN categories c ON r.scope_type = 'category' AND c.id = r.scope_id
     LEFT JOIN products p ON r.scope_type = 'product' AND p.id = r.scope_id
     LEFT JOIN users u ON u.id = r.run_by
     ORDER BY r.id DESC LIMIT ?`,
    opts.limit ?? 15,
  );
}

/** Most recent saved run for a scope, preferring the requested horizon when one exists. */
export function latestRunId(db: DB, scope: ScopeType, id: number, horizon?: number): number | null {
  if (horizon) {
    const exact = rows<{ id: number }>(
      db, "SELECT id FROM forecast_runs WHERE scope_type = ? AND scope_id = ? AND horizon_months = ? ORDER BY id DESC LIMIT 1", scope, id, horizon,
    )[0];
    if (exact) return exact.id;
  }
  const any = rows<{ id: number }>(db, "SELECT id FROM forecast_runs WHERE scope_type = ? AND scope_id = ? ORDER BY id DESC LIMIT 1", scope, id)[0];
  return any ? any.id : null;
}
