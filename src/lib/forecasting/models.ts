/**
 * Time-series forecasting models, written from scratch in plain TypeScript (no libraries).
 *
 * HONEST NOTE (for the viva): these are simplified, educational implementations. They follow the standard
 * textbook equations (Hyndman & Athanasopoulos, "Forecasting: Principles and Practice"; Box-Jenkins) but they are
 * NOT a port of statsmodels / R forecast. Differences worth knowing:
 *   - ARIMA / SARIMA are fitted by CONDITIONAL SUM OF SQUARES (CSS) with a Nelder-Mead optimiser, not by exact
 *     maximum likelihood (Kalman filter). Pre-sample values are assumed to be 0 (i.e. equal to the mean).
 *   - The mean is removed (sample mean) only when no differencing is used; with differencing there is no drift term.
 *   - Only a small grid of orders is searched (p,q in 0..2 (not both 2), d in 0..1 for ARIMA; three classic seasonal
 *     specifications for SARIMA) and the winner is picked by AICc computed from the CSS residuals.
 *   - No prediction intervals are produced (the charts show an RMSE band, which is not a confidence interval).
 *
 * Every model has the shape  fit(series, horizon, opts) -> { forecast, params }  where `forecast` has `horizon`
 * non-negative numbers (unit sales cannot be negative, so values are clamped at 0; rounding is left to the UI).
 * Each model also has a plain  (series, horizon, opts) => number[]  wrapper.
 */
import { nelderMead } from "./optimize.ts";

export type ModelId = "ma" | "ses" | "holt_winters" | "arima" | "sarima";
export const MODEL_IDS: ModelId[] = ["ma", "ses", "holt_winters", "arima", "sarima"];
export const MODEL_LABELS: Record<ModelId, string> = {
  ma: "Moving average (3)",
  ses: "Simple exponential smoothing",
  holt_winters: "Holt-Winters (additive seasonal)",
  arima: "ARIMA",
  sarima: "Seasonal ARIMA (SARIMA)",
};

export type ModelParams = Record<string, number | string | boolean>;
export type FitResult = { forecast: number[]; params: ModelParams };
export type FitFn = (series: number[], horizon: number, opts?: Record<string, number>) => FitResult;

/** Thrown when a model cannot be fitted to the series (too short, degenerate...). Callers skip the model. */
export class ModelUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ModelUnavailableError";
  }
}

/** Seasonal period: monthly data, yearly cycle. */
export const PERIOD = 12;

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const clamp0 = (xs: number[]) => xs.map((v) => (Number.isFinite(v) && v > 0 ? v : 0));
const r4 = (v: number) => Math.round(v * 1e4) / 1e4;

function assertFinite(xs: number[], model: string): number[] {
  if (xs.some((v) => !Number.isFinite(v))) throw new ModelUnavailableError(`${model}: numerical failure`);
  return xs;
}

/* -------------------------------------------------------------------------- */
/* 1. Moving average                                                           */
/* -------------------------------------------------------------------------- */

/** Forecast = mean of the last `window` observations, held flat over the horizon. Baseline model. */
export function fitMovingAverage(series: number[], horizon: number, opts: Record<string, number> = {}): FitResult {
  if (series.length === 0) throw new ModelUnavailableError("ma: empty series");
  const window = Math.max(1, Math.min(Math.floor(opts.window ?? 3), series.length));
  const level = mean(series.slice(-window));
  return { forecast: clamp0(new Array(horizon).fill(level)), params: { window } };
}

/* -------------------------------------------------------------------------- */
/* 2. Simple exponential smoothing                                             */
/* -------------------------------------------------------------------------- */

/**
 * SES: level_t = alpha*y_t + (1-alpha)*level_{t-1}; one-step forecast = previous level; the multi-step forecast is
 * the last level held flat. alpha is grid-searched (0.05..0.95) by minimising the in-sample one-step SSE.
 */
export function fitSES(series: number[], horizon: number): FitResult {
  const n = series.length;
  if (n < 2) return fitMovingAverage(series, horizon, { window: 1 });
  let best = { alpha: 0.5, sse: Infinity, level: series[0] };
  for (let a = 1; a <= 19; a++) {
    const alpha = a * 0.05;
    let level = series[0];
    let sse = 0;
    for (let t = 1; t < n; t++) {
      const e = series[t] - level;
      sse += e * e;
      level += alpha * e;
    }
    if (sse < best.sse - 1e-12) best = { alpha, sse, level };
  }
  return {
    forecast: clamp0(new Array(horizon).fill(best.level)),
    params: { alpha: r4(best.alpha), sse: r4(best.sse) },
  };
}

/* -------------------------------------------------------------------------- */
/* 3. Holt (linear trend) and Holt-Winters (additive seasonal)                 */
/* -------------------------------------------------------------------------- */

/** Holt's linear-trend method (used as the fallback when there are fewer than 2 full seasons). */
export function fitHolt(series: number[], horizon: number): FitResult {
  const n = series.length;
  if (n < 4) return fitSES(series, horizon);
  const k = Math.min(3, n - 1);
  const b0 = (series[k] - series[0]) / k;
  let best = { alpha: 0.5, beta: 0.1, sse: Infinity, level: series[0], trend: b0 };
  for (let a = 1; a <= 9; a++) {
    for (const beta of [0.01, 0.05, 0.1, 0.2, 0.3, 0.5]) {
      const alpha = a * 0.1;
      let level = series[0];
      let trend = b0;
      let sse = 0;
      for (let t = 1; t < n; t++) {
        const pred = level + trend;
        const e = series[t] - pred;
        sse += e * e;
        const newLevel = alpha * series[t] + (1 - alpha) * pred;
        trend = beta * (newLevel - level) + (1 - beta) * trend;
        level = newLevel;
      }
      if (sse < best.sse - 1e-12) best = { alpha, beta, sse, level, trend };
    }
  }
  const forecast = clamp0(Array.from({ length: horizon }, (_, h) => best.level + (h + 1) * best.trend));
  return {
    forecast,
    params: { alpha: r4(best.alpha), beta: r4(best.beta), sse: r4(best.sse), seasonal: false, fallback: "holt" },
  };
}

type HWState = { sse: number; level: number; trend: number; seasonal: number[] };

/** One pass of the additive Holt-Winters recursions over y[m..n-1] for fixed smoothing parameters. */
function hwFilter(y: number[], m: number, alpha: number, beta: number, gamma: number, init: HWState): HWState {
  let level = init.level;
  let trend = init.trend;
  const s = init.seasonal.slice();
  let sse = 0;
  for (let t = m; t < y.length; t++) {
    const i = t % m;
    const pred = level + trend + s[i];
    const e = y[t] - pred;
    sse += e * e;
    const prior = level + trend;
    const newLevel = alpha * (y[t] - s[i]) + (1 - alpha) * prior;
    s[i] = gamma * (y[t] - prior) + (1 - gamma) * s[i];
    trend = beta * (newLevel - level) + (1 - beta) * trend;
    level = newLevel;
  }
  return { sse, level, trend, seasonal: s };
}

/**
 * Additive Holt-Winters, period 12:
 *   level_t  = a (y_t - s_{t-m}) + (1-a)(level_{t-1} + trend_{t-1})
 *   trend_t  = b (level_t - level_{t-1}) + (1-b) trend_{t-1}
 *   s_t      = g (y_t - level_{t-1} - trend_{t-1}) + (1-g) s_{t-m}
 *   forecast(h) = level + h*trend + s_{n+h-m}
 * Initialisation from the first two seasons: trend = (mean of season 2 - mean of season 1)/m, and the initial
 * seasonal indices are the first-season deviations from that linear trend. a, b, g are grid-searched by
 * minimising the in-sample one-step SSE. Falls back to Holt's method when there are fewer than 24 points.
 */
export function fitHoltWinters(series: number[], horizon: number): FitResult {
  const m = PERIOD;
  const n = series.length;
  if (n < 2 * m) return fitHolt(series, horizon);

  const mean1 = mean(series.slice(0, m));
  const mean2 = mean(series.slice(m, 2 * m));
  const b0 = (mean2 - mean1) / m;
  const init: HWState = {
    sse: 0,
    level: mean1 + (b0 * (m - 1)) / 2,
    trend: b0,
    seasonal: Array.from({ length: m }, (_, i) => series[i] - (mean1 + b0 * (i - (m - 1) / 2))),
  };

  const alphas = [0.05, 0.15, 0.25, 0.35, 0.5, 0.65, 0.8, 0.95];
  const betas = [0.01, 0.05, 0.1, 0.2, 0.3];
  const gammas = [0.05, 0.15, 0.3, 0.5, 0.7, 0.9];
  let best: (HWState & { alpha: number; beta: number; gamma: number }) | null = null;
  for (const alpha of alphas) {
    for (const beta of betas) {
      for (const gamma of gammas) {
        const st = hwFilter(series, m, alpha, beta, gamma, init);
        if (!best || st.sse < best.sse - 1e-12) best = { ...st, alpha, beta, gamma };
      }
    }
  }
  const b = best!;
  const forecast = clamp0(
    Array.from({ length: horizon }, (_, h) => b.level + (h + 1) * b.trend + b.seasonal[(n + h) % m]),
  );
  return {
    forecast: assertFinite(forecast, "holt_winters"),
    params: { alpha: r4(b.alpha), beta: r4(b.beta), gamma: r4(b.gamma), sse: r4(b.sse), period: m, seasonal: true },
  };
}

/* -------------------------------------------------------------------------- */
/* 4. ARIMA / SARIMA by conditional sum of squares                             */
/* -------------------------------------------------------------------------- */

export type ArimaSpec = { p: number; d: number; q: number; P: number; D: number; Q: number; m: number };

function diffLag(x: number[], lag: number): number[] {
  const out: number[] = [];
  for (let t = lag; t < x.length; t++) out.push(x[t] - x[t - lag]);
  return out;
}

/** Multiply (1 - a1 B - a2 B^2 ...) by a seasonal (1 - A1 B^m ...) and return the combined lag coefficients. */
function expandPoly(nonSeasonal: number[], seasonal: number[], m: number, sign: 1 | -1): number[] {
  // Represent as polynomials in B with constant term 1: 1 + sign*c1 B + ...
  const a = [1, ...nonSeasonal.map((c) => sign * c)];
  const sPoly = new Array<number>(seasonal.length * m + 1).fill(0);
  sPoly[0] = 1;
  seasonal.forEach((c, i) => (sPoly[(i + 1) * m] = sign * c));
  const prod = new Array<number>(a.length + sPoly.length - 1).fill(0);
  for (let i = 0; i < a.length; i++) for (let j = 0; j < sPoly.length; j++) prod[i + j] += a[i] * sPoly[j];
  return prod.slice(1).map((c) => sign * c); // back to coefficient form: lag k has weight c_k
}

/** Stationarity / invertibility check for a polynomial factor of order <= 2. */
function factorOk(c: number[]): boolean {
  if (c.length === 0) return true;
  if (c.length === 1) return Math.abs(c[0]) < 0.995;
  return c[1] < 0.995 && c[1] + c[0] < 0.995 && c[1] - c[0] < 0.995;
}

let scratch = new Float64Array(256);

/** ARMA residuals e_t = z_t - sum ar_i z_{t-i} - sum ma_j e_{t-j}; pre-sample values are 0. SSE skips the first `burn`. */
function armaSSE(z: number[], ar: number[], ma: number[], burn: number): number {
  const n = z.length;
  if (scratch.length < n) scratch = new Float64Array(n * 2);
  const e = scratch;
  let sse = 0;
  for (let t = 0; t < n; t++) {
    let pred = 0;
    const pa = Math.min(ar.length, t);
    for (let i = 0; i < pa; i++) pred += ar[i] * z[t - 1 - i];
    const pm = Math.min(ma.length, t);
    for (let j = 0; j < pm; j++) pred += ma[j] * e[t - 1 - j];
    const r = z[t] - pred;
    e[t] = r;
    if (t >= burn) sse += r * r;
  }
  return sse;
}

type ArmaCoefs = { ar: number[]; ma: number[]; phi: number[]; theta: number[]; Phi: number[]; Theta: number[] };

function unpack(x: number[], s: ArimaSpec): ArmaCoefs {
  const phi = x.slice(0, s.p);
  const theta = x.slice(s.p, s.p + s.q);
  const Phi = x.slice(s.p + s.q, s.p + s.q + s.P);
  const Theta = x.slice(s.p + s.q + s.P, s.p + s.q + s.P + s.Q);
  return {
    phi, theta, Phi, Theta,
    ar: Phi.length ? expandPoly(phi, Phi, s.m, -1) : phi,
    ma: Theta.length ? expandPoly(theta, Theta, s.m, 1) : theta,
  };
}

type ArimaFit = {
  spec: ArimaSpec;
  coefs: ArmaCoefs;
  sse: number;
  nResid: number;
  aicc: number;
  forecast: number[];
};

/**
 * Fit one (p,d,q)(P,D,Q)m specification by CSS and forecast `horizon` steps.
 *   1. difference the series d times (lag 1) and D times (lag m) -> w
 *   2. if no differencing, subtract the sample mean
 *   3. minimise the CSS of  phi(B) Phi(B^m) w_t = theta(B) Theta(B^m) e_t  over the AR/MA coefficients (Nelder-Mead)
 *   4. forecast w recursively (future shocks = 0), add the mean back, then undo the differencing.
 * Returns null if the series is too short for this specification.
 */
export function fitArimaSpec(series: number[], horizon: number, spec: ArimaSpec): ArimaFit | null {
  const { d, D, m } = spec;
  const levels: number[][] = [series];
  const lags: number[] = [];
  let w = series;
  for (let i = 0; i < d; i++) { w = diffLag(w, 1); levels.push(w); lags.push(1); }
  for (let i = 0; i < D; i++) { w = diffLag(w, m); levels.push(w); lags.push(m); }
  const k = spec.p + spec.q + spec.P + spec.Q;
  if (w.length < Math.max(10, k + 6)) return null;

  const mu = d + D === 0 ? mean(w) : 0;
  const z = w.map((v) => v - mu);
  const burn = spec.p;

  const objective = (x: number[]): number => {
    const c = unpack(x, spec);
    if (!factorOk(c.phi) || !factorOk(c.Phi) || !factorOk(c.theta) || !factorOk(c.Theta)) return 1e15;
    return armaSSE(z, c.ar, c.ma, burn);
  };

  let x: number[] = new Array(k).fill(0);
  let sse = objective(x);
  if (k > 0) {
    const r1 = nelderMead(objective, x, { step: 0.2, tol: 1e-7, maxIter: 50 * k });
    const r2 = nelderMead(objective, r1.x, { step: 0.03, tol: 1e-7, maxIter: 25 * k }); // restart to polish the optimum
    x = r2.fx <= r1.fx ? r2.x : r1.x;
    sse = Math.min(r1.fx, r2.fx);
  }
  const coefs = unpack(x, spec);

  // residuals again, to seed the MA part of the forecast recursion
  const nz = z.length;
  const e = new Array<number>(nz).fill(0);
  for (let t = 0; t < nz; t++) {
    let pred = 0;
    for (let i = 0; i < coefs.ar.length; i++) if (t - 1 - i >= 0) pred += coefs.ar[i] * z[t - 1 - i];
    for (let j = 0; j < coefs.ma.length; j++) if (t - 1 - j >= 0) pred += coefs.ma[j] * e[t - 1 - j];
    e[t] = z[t] - pred;
  }
  const zExt = z.slice();
  const eExt = e.slice();
  const fz: number[] = [];
  for (let h = 0; h < horizon; h++) {
    const t = nz + h;
    let pred = 0;
    for (let i = 0; i < coefs.ar.length; i++) if (t - 1 - i >= 0) pred += coefs.ar[i] * zExt[t - 1 - i];
    for (let j = 0; j < coefs.ma.length; j++) if (t - 1 - j >= 0) pred += coefs.ma[j] * eExt[t - 1 - j];
    zExt.push(pred);
    eExt.push(0);
    fz.push(pred + mu);
  }

  // undo differencing, deepest level first
  let fc = fz;
  for (let li = lags.length - 1; li >= 0; li--) {
    const base = levels[li];
    const lag = lags[li];
    const out: number[] = [];
    for (let h = 0; h < fc.length; h++) {
      const prev = h - lag >= 0 ? out[h - lag] : base[base.length + h - lag];
      out.push(prev + fc[h]);
    }
    fc = out;
  }

  const nResid = nz - burn;
  const kk = k + (d + D === 0 ? 1 : 0) + 1; // + mean (if estimated) + error variance
  const aic = nResid * Math.log(Math.max(sse / nResid, 1e-12)) + 2 * kk;
  const aicc = nResid - kk - 1 > 0 ? aic + (2 * kk * (kk + 1)) / (nResid - kk - 1) : Infinity;
  if (fc.some((v) => !Number.isFinite(v))) return null;
  return { spec, coefs, sse, nResid, aicc, forecast: fc };
}

function describeArima(fit: ArimaFit): ModelParams {
  const s = fit.spec;
  const params: ModelParams = {
    order: `(${s.p},${s.d},${s.q})`,
    p: s.p, d: s.d, q: s.q,
  };
  if (s.m > 1) {
    params.seasonalOrder = `(${s.P},${s.D},${s.Q})${s.m}`;
    params.P = s.P; params.D = s.D; params.Q = s.Q; params.period = s.m;
  }
  fit.coefs.phi.forEach((c, i) => (params[`phi${i + 1}`] = r4(c)));
  fit.coefs.theta.forEach((c, i) => (params[`theta${i + 1}`] = r4(c)));
  fit.coefs.Phi.forEach((c, i) => (params[`Phi${i + 1}`] = r4(c)));
  fit.coefs.Theta.forEach((c, i) => (params[`Theta${i + 1}`] = r4(c)));
  params.sse = r4(fit.sse);
  params.aicc = Number.isFinite(fit.aicc) ? r4(fit.aicc) : "n/a";
  return params;
}

function bestOf(fits: (ArimaFit | null)[], name: string): ArimaFit {
  const ok = fits.filter((f): f is ArimaFit => f !== null);
  if (ok.length === 0) throw new ModelUnavailableError(`${name}: series too short`);
  // lowest AICc; if all are Infinity (tiny samples) fall back to lowest SSE
  return ok.reduce((a, b) => {
    if (Number.isFinite(a.aicc) || Number.isFinite(b.aicc)) return b.aicc < a.aicc ? b : a;
    return b.sse < a.sse ? b : a;
  });
}

/** ARIMA(p,d,q), p,q in 0..2 (not both 2), d in 0..1, chosen by AICc over the 16 candidates. */
export function fitARIMA(series: number[], horizon: number): FitResult {
  if (series.length < 12) throw new ModelUnavailableError("arima: needs at least 12 observations");
  const fits: (ArimaFit | null)[] = [];
  for (let d = 0; d <= 1; d++) {
    for (let p = 0; p <= 2; p++) {
      for (let q = 0; q <= 2; q++) {
        if (p === 2 && q === 2) continue; // ARMA(2,2) is rarely identifiable on <= 3 years of monthly data
        fits.push(fitArimaSpec(series, horizon, { p, d, q, P: 0, D: 0, Q: 0, m: 1 }));
      }
    }
  }
  const best = bestOf(fits, "arima");
  return { forecast: clamp0(assertFinite(best.forecast, "arima")), params: describeArima(best) };
}

/** Seasonal specifications tried by SARIMA (the second one is Box-Jenkins' "airline model"). */
export const SARIMA_SPECS: ArimaSpec[] = [
  { p: 1, d: 0, q: 0, P: 1, D: 1, Q: 0, m: PERIOD },
  { p: 0, d: 1, q: 1, P: 0, D: 1, Q: 1, m: PERIOD },
  { p: 1, d: 1, q: 0, P: 0, D: 1, Q: 1, m: PERIOD },
];

/** SARIMA(p,d,q)(P,D,Q)12 chosen by AICc among SARIMA_SPECS. Needs roughly 25+ monthly observations. */
export function fitSARIMA(series: number[], horizon: number): FitResult {
  if (series.length < PERIOD + 13) throw new ModelUnavailableError("sarima: needs at least 25 observations");
  const best = bestOf(SARIMA_SPECS.map((s) => fitArimaSpec(series, horizon, s)), "sarima");
  return { forecast: clamp0(assertFinite(best.forecast, "sarima")), params: describeArima(best) };
}

/* -------------------------------------------------------------------------- */
/* Registry and plain wrappers                                                 */
/* -------------------------------------------------------------------------- */

export const MODEL_FITTERS: Record<ModelId, FitFn> = {
  ma: fitMovingAverage,
  ses: (s, h) => fitSES(s, h),
  holt_winters: (s, h) => fitHoltWinters(s, h),
  arima: (s, h) => fitARIMA(s, h),
  sarima: (s, h) => fitSARIMA(s, h),
};

export const movingAverage = (series: number[], horizon: number, opts?: Record<string, number>) => fitMovingAverage(series, horizon, opts).forecast;
export const simpleExpSmoothing = (series: number[], horizon: number) => fitSES(series, horizon).forecast;
export const holtWinters = (series: number[], horizon: number) => fitHoltWinters(series, horizon).forecast;
export const arima = (series: number[], horizon: number) => fitARIMA(series, horizon).forecast;
export const sarima = (series: number[], horizon: number) => fitSARIMA(series, horizon).forecast;
