/**
 * Out-of-sample evaluation of forecasting models and model selection.
 *
 * Method: rolling-origin hold-out (time-series cross-validation). For an origin T the model is trained on
 * y[0..T) only and asked to predict the next `testSize` months, which are then compared with what really sold.
 * Fold 0 is the plain hold-out (train on all but the last 6 months, test on the last 6). Earlier origins, spaced
 * `step` months apart, are added while at least `minTrain` (24) months remain for training, so that seasonal
 * models always see two full years. Errors of all folds are pooled before the metrics are computed; the model
 * with the lowest pooled RMSE is selected (ties broken by MAE).
 *
 * Metrics (a = actual, f = forecast):
 *   MAE   = mean |a - f|
 *   RMSE  = sqrt(mean (a - f)^2)
 *   MAPE  = 100 * mean |a - f| / a, computed ONLY over months with a > 0 (percentage error is undefined when the
 *           actual is zero; such months are skipped and counted in `mapeSkipped`). null if every actual is zero.
 *   sMAPE = 100 * mean 2|a - f| / (|a| + |f|); a month with a = f = 0 counts as a perfect forecast (error 0).
 */
import { MODEL_FITTERS, MODEL_IDS, type ModelId } from "./models.ts";

export type Metrics = {
  mae: number;
  rmse: number;
  mape: number | null;
  smape: number | null;
  /** number of (actual, forecast) pairs */
  n: number;
  /** months excluded from MAPE because the actual was zero */
  mapeSkipped: number;
};

export function computeMetrics(actual: number[], predicted: number[]): Metrics {
  const n = Math.min(actual.length, predicted.length);
  if (n === 0) return { mae: NaN, rmse: NaN, mape: null, smape: null, n: 0, mapeSkipped: 0 };
  let abs = 0;
  let sq = 0;
  let pct = 0;
  let pctN = 0;
  let sp = 0;
  for (let i = 0; i < n; i++) {
    const a = actual[i];
    const f = predicted[i];
    const e = Math.abs(a - f);
    abs += e;
    sq += e * e;
    if (a > 0) {
      pct += e / a;
      pctN++;
    }
    const den = Math.abs(a) + Math.abs(f);
    if (den > 0) sp += (2 * e) / den;
  }
  return {
    mae: abs / n,
    rmse: Math.sqrt(sq / n),
    mape: pctN > 0 ? (100 * pct) / pctN : null,
    smape: (100 * sp) / n,
    n,
    mapeSkipped: n - pctN,
  };
}

export type EvalOptions = {
  /** months held out per fold (default 6, reduced for short series) */
  testSize?: number;
  /** maximum number of rolling origins (default 3) */
  folds?: number;
  /** months between origins (default 3) */
  step?: number;
  /** earlier origins are only used while the training window is at least this long (default 24) */
  minTrain?: number;
  candidates?: ModelId[];
};

/** Training-window lengths of the rolling origins, newest first (index 0 is the final hold-out). */
export function planFolds(n: number, opts: EvalOptions = {}): { trainLen: number; testSize: number }[] {
  const testSize = opts.testSize ?? Math.min(6, Math.floor(n / 3));
  if (testSize < 1 || n - testSize < 6) return [];
  const folds = opts.folds ?? 3;
  const step = opts.step ?? 3;
  const minTrain = opts.minTrain ?? 24;
  const out = [{ trainLen: n - testSize, testSize }];
  for (let k = 1; k < folds; k++) {
    const trainLen = n - testSize - k * step;
    if (trainLen < minTrain) break;
    out.push({ trainLen, testSize });
  }
  return out;
}

export type ModelEvaluation = {
  model: ModelId;
  available: boolean;
  note?: string;
  /** pooled over the common folds (those where every available model could be fitted), so models are comparable */
  metrics: Metrics | null;
  /** fold 0 only: predictions for the last `testSize` months (for the actual-vs-predicted view) */
  holdout: number[] | null;
  holdoutMetrics: Metrics | null;
  /** number of rolling-origin folds the metrics are pooled over (identical for all available models) */
  foldsUsed: number;
};

export type EvaluationResult = {
  testSize: number;
  folds: number;
  /** the actual values of the final hold-out window */
  holdoutActual: number[];
  rows: ModelEvaluation[];
  selected: ModelId | null;
};

/** Lowest RMSE wins; MAE breaks ties; remaining ties keep candidate order. */
export function selectBestModel(rows: Pick<ModelEvaluation, "model" | "available" | "metrics">[]): ModelId | null {
  let best: (typeof rows)[number] | null = null;
  for (const r of rows) {
    if (!r.available || !r.metrics || !Number.isFinite(r.metrics.rmse)) continue;
    if (!best || !best.metrics) {
      best = r;
      continue;
    }
    const dr = r.metrics.rmse - best.metrics.rmse;
    const tol = 1e-9 * (1 + best.metrics.rmse);
    if (dr < -tol || (Math.abs(dr) <= tol && r.metrics.mae < best.metrics.mae - 1e-9)) best = r;
  }
  return best ? best.model : null;
}

/** Evaluate every candidate model by rolling-origin hold-out and choose the best one. */
export function evaluateModels(series: number[], opts: EvalOptions = {}): EvaluationResult {
  const n = series.length;
  const plan = planFolds(n, opts);
  const candidates = opts.candidates ?? MODEL_IDS;
  if (plan.length === 0) {
    return {
      testSize: 0,
      folds: 0,
      holdoutActual: [],
      rows: candidates.map((model) => ({
        model, available: false, note: "Not enough history to evaluate", metrics: null, holdout: null, holdoutMetrics: null, foldsUsed: 0,
      })),
      selected: null,
    };
  }

  // Fit every candidate on every fold first. A model that throws on a non-final fold (e.g. SARIMA needs 25+ months)
  // would otherwise be pooled over fewer folds than the others, which makes RMSE comparisons unfair.
  type Fit = { forecast: number[] } | { error: string };
  const fits = new Map<ModelId, Fit[]>(
    candidates.map((model) => [
      model,
      plan.map((fold): Fit => {
        try {
          return { forecast: MODEL_FITTERS[model](series.slice(0, fold.trainLen), fold.testSize).forecast };
        } catch (err) {
          return { error: err instanceof Error ? err.message : "could not be fitted" };
        }
      }),
    ]),
  );
  // A model that cannot be fitted on the final hold-out fold (index 0) is not a valid candidate.
  const available = (model: ModelId) => "forecast" in fits.get(model)![0];
  // Common fold set: folds where EVERY available candidate fitted. Fold 0 is fitted by construction, so it is never empty;
  // if it somehow were, fall back to each model's own folds and exclude models with incomplete folds from selection below.
  const common = plan.map((_, idx) => candidates.filter(available).every((m) => "forecast" in fits.get(m)![idx]));
  const useCommon = common.some(Boolean);

  const rows: ModelEvaluation[] = candidates.map((model) => {
    const f = fits.get(model)!;
    const first = f[0];
    const ok = available(model);
    const actuals: number[] = [];
    const preds: number[] = [];
    let used = 0;
    f.forEach((fit, idx) => {
      if (!("forecast" in fit) || (useCommon && !common[idx])) return;
      const fold = plan[idx];
      actuals.push(...series.slice(fold.trainLen, fold.trainLen + fold.testSize));
      preds.push(...fit.forecast);
      used++;
    });
    const t = plan[0];
    return {
      model,
      available: ok,
      note: "error" in first ? first.error : undefined,
      metrics: ok ? computeMetrics(actuals, preds) : null,
      holdout: "forecast" in first ? first.forecast : null,
      holdoutMetrics: "forecast" in first ? computeMetrics(series.slice(t.trainLen, t.trainLen + t.testSize), first.forecast) : null,
      foldsUsed: ok ? used : 0,
    };
  });
  // Fallback only (empty common set): do not let a model pooled over fewer folds win.
  const complete = useCommon ? rows : rows.map((r) => (r.foldsUsed < plan.length ? { ...r, available: false } : r));

  const t0 = plan[0];
  return {
    testSize: t0.testSize,
    folds: plan.length,
    holdoutActual: series.slice(t0.trainLen, t0.trainLen + t0.testSize),
    rows,
    selected: selectBestModel(complete),
  };
}
