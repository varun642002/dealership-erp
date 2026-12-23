import test from "node:test";
import assert from "node:assert/strict";
import {
  arima, fitARIMA, fitHoltWinters, fitSARIMA, holtWinters, movingAverage, sarima, simpleExpSmoothing,
} from "../src/lib/forecasting/models.ts";
import { computeMetrics, evaluateModels, planFolds, selectBestModel } from "../src/lib/forecasting/evaluate.ts";
import { addMonths, lastCompleteMonth, monthDiff, monthRange, seasonOf } from "../src/lib/forecasting/months.ts";
import { nelderMead } from "../src/lib/forecasting/optimize.ts";

/** Deterministic pseudo-noise in [-1, 1) so the tests never flake. */
function lcg(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return (s / 2 ** 32) * 2 - 1;
  };
}

const seasonal = (n: number, noise = 1.5, seed = 7) => {
  const r = lcg(seed);
  return Array.from({ length: n }, (_, t) => Math.max(0, 50 + 30 * Math.sin((2 * Math.PI * t) / 12) + noise * r()));
};
const near = (a: number, b: number, tol: number, msg?: string) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ""} ${a} vs ${b} (tol ${tol})`);

test("month helpers", () => {
  assert.equal(addMonths("2026-11", 1), "2026-12");
  assert.equal(addMonths("2026-12", 1), "2027-01");
  assert.equal(addMonths("2024-01", -1), "2023-12");
  assert.equal(monthDiff("2024-01", "2026-11"), 34);
  assert.equal(monthRange("2024-01", "2026-11").length, 35);
  assert.equal(lastCompleteMonth("2026-12-22"), "2026-11");
  assert.equal(lastCompleteMonth("2027-01-01"), "2026-12");
  assert.deepEqual([4, 5, 6, 10, 11, 12, 1, 3].map(seasonOf), ["Zaid", "Zaid", "Kharif", "Kharif", "Rabi", "Rabi", "Rabi", "Rabi"]);
});

test("Nelder-Mead minimises a quadratic", () => {
  const r = nelderMead(([x, y]) => (x - 1) ** 2 + (y + 2) ** 2, [0, 0]);
  near(r.x[0], 1, 1e-3);
  near(r.x[1], -2, 1e-3);
});

test("flat series: every model forecasts the constant", () => {
  const y = new Array(36).fill(20);
  for (const f of [movingAverage, simpleExpSmoothing, holtWinters, arima, sarima]) {
    const fc = f(y, 6);
    assert.equal(fc.length, 6);
    for (const v of fc) near(v, 20, 0.5, f.name);
  }
});

test("linear trend: Holt-Winters (Holt fallback), ARIMA(d=1) and SES/MA lag behind", () => {
  const y = Array.from({ length: 20 }, (_, t) => 10 + 2 * t); // next values 50, 52, 54
  const hw = holtWinters(y, 3); // < 24 points -> Holt fallback
  near(hw[0], 50, 1.5);
  near(hw[2], 54, 3);
  // the flat models cannot follow the trend: they stay at or below the last observation (48)
  assert.ok(movingAverage(y, 3)[0] < 48);
  assert.ok(simpleExpSmoothing(y, 3)[0] <= 48.0001);
  // ARIMA picks a differenced specification and continues upward
  const ar = fitARIMA(y, 3);
  assert.ok(ar.forecast[0] > 46, `arima forecast ${ar.forecast[0]}`);
});

test("forecasts are never negative", () => {
  const y = Array.from({ length: 30 }, (_, t) => Math.max(0, 40 - 2 * t));
  for (const f of [movingAverage, simpleExpSmoothing, holtWinters, arima, sarima]) {
    for (const v of f(y, 12)) assert.ok(v >= 0 && Number.isFinite(v), f.name);
  }
});

test("seasonal series: Holt-Winters and SARIMA beat the moving average", () => {
  const full = seasonal(48);
  const train = full.slice(0, 36);
  const actual = full.slice(36);
  const rmse = (fc: number[]) => computeMetrics(actual, fc).rmse;
  const ma = rmse(movingAverage(train, 12));
  const hw = rmse(holtWinters(train, 12));
  const sa = rmse(sarima(train, 12));
  assert.ok(hw < ma / 2, `HW ${hw} vs MA ${ma}`);
  assert.ok(sa < ma / 2, `SARIMA ${sa} vs MA ${ma}`);
  assert.ok(hw < 6, `HW rmse ${hw}`);
});

test("Holt-Winters falls back to Holt below 24 points and reports it", () => {
  const r = fitHoltWinters(seasonal(18), 3);
  assert.equal(r.params.fallback, "holt");
  assert.equal(r.forecast.length, 3);
});

test("SARIMA reports the selected order and refuses very short series", () => {
  const r = fitSARIMA(seasonal(36), 6);
  assert.match(String(r.params.seasonalOrder), /^\(\d,\d,\d\)12$/);
  assert.throws(() => fitSARIMA(seasonal(20), 3), /sarima/);
});

test("fitting is fast (< 1s per series for all models)", () => {
  const y = seasonal(35, 4, 99);
  const t0 = Date.now();
  fitARIMA(y, 6);
  fitSARIMA(y, 6);
  fitHoltWinters(y, 6);
  assert.ok(Date.now() - t0 < 1000, `took ${Date.now() - t0} ms`);
});

test("metrics against hand-computed values", () => {
  const m = computeMetrics([10, 20, 30, 40], [12, 18, 33, 36]);
  // errors: 2, 2, 3, 4 -> MAE 11/4 = 2.75; RMSE = sqrt((4+4+9+16)/4) = sqrt(8.25)
  near(m.mae, 2.75, 1e-12);
  near(m.rmse, Math.sqrt(8.25), 1e-12);
  // MAPE = mean(2/10, 2/20, 3/30, 4/40) = (0.2+0.1+0.1+0.1)/4 = 0.125 -> 12.5 %
  near(m.mape!, 12.5, 1e-9);
  // sMAPE = mean(4/22, 4/38, 6/63, 8/76) * 100
  near(m.smape!, (100 * (4 / 22 + 4 / 38 + 6 / 63 + 8 / 76)) / 4, 1e-9);
  assert.equal(m.n, 4);
  assert.equal(m.mapeSkipped, 0);
});

test("MAPE skips zero actuals; sMAPE counts 0/0 as a perfect month", () => {
  const m = computeMetrics([0, 10, 0], [0, 5, 2]);
  near(m.mape!, 50, 1e-9); // only the month with actual 10 counts
  assert.equal(m.mapeSkipped, 2);
  // sMAPE: month1 0, month2 2*5/15, month3 2*2/2 = 2 -> (0 + 0.6667 + 2)/3
  near(m.smape!, (100 * (0 + 10 / 15 + 2)) / 3, 1e-9);
  assert.equal(computeMetrics([0, 0], [1, 1]).mape, null);
});

test("selectBestModel: lowest RMSE, MAE breaks ties, unavailable models ignored", () => {
  const mk = (model: "ma" | "ses" | "arima", rmse: number, mae: number, available = true) => ({
    model, available, metrics: available ? { mae, rmse, mape: null, smape: null, n: 6, mapeSkipped: 0 } : null,
  });
  assert.equal(selectBestModel([mk("ma", 5, 4), mk("ses", 3, 3), mk("arima", 4, 1)]), "ses");
  assert.equal(selectBestModel([mk("ma", 3, 4), mk("ses", 3, 2.5), mk("arima", 4, 1)]), "ses");
  assert.equal(selectBestModel([mk("ma", 5, 4), mk("arima", 1, 1, false)]), "ma");
  assert.equal(selectBestModel([mk("ma", 5, 4, false)]), null);
});

test("planFolds: rolling origins need >= 24 training months", () => {
  assert.deepEqual(planFolds(35).map((f) => f.trainLen), [29, 26]);
  assert.deepEqual(planFolds(36).map((f) => f.trainLen), [30, 27, 24]);
  assert.deepEqual(planFolds(24).map((f) => f.trainLen), [18]);
  assert.deepEqual(planFolds(5), []);
});

test("evaluateModels on a seasonal series selects a seasonal model and exposes the hold-out", () => {
  const y = seasonal(36, 2, 3);
  const ev = evaluateModels(y);
  assert.equal(ev.testSize, 6);
  assert.equal(ev.holdoutActual.length, 6);
  assert.ok(ev.selected === "holt_winters" || ev.selected === "sarima", `selected ${ev.selected}`);
  const ma = ev.rows.find((r) => r.model === "ma")!;
  const best = ev.rows.find((r) => r.model === ev.selected)!;
  assert.ok(best.metrics!.rmse < ma.metrics!.rmse / 2);
  assert.equal(best.holdout!.length, 6);
});

test("evaluateModels pools every model over the same folds (SARIMA needs 25+ months, so the 24-month fold is dropped for all)", () => {
  const ev = evaluateModels(seasonal(36, 2, 3));
  const avail = ev.rows.filter((r) => r.available);
  assert.ok(avail.some((r) => r.model === "sarima"));
  assert.equal(ev.folds, 3);
  assert.ok(avail.every((r) => r.foldsUsed === 2), JSON.stringify(avail.map((r) => [r.model, r.foldsUsed])));
  assert.ok(avail.every((r) => r.metrics!.n === 2 * ev.testSize));
  // Without SARIMA in the pool all three folds are usable again.
  const noSarima = evaluateModels(seasonal(36, 2, 3), { candidates: ["ma", "ses", "holt_winters", "arima"] });
  assert.ok(noSarima.rows.filter((r) => r.available).every((r) => r.foldsUsed === 3));
});

test("evaluateModels on a very short series reports nothing to evaluate", () => {
  const ev = evaluateModels([1, 2, 3]);
  assert.equal(ev.selected, null);
  assert.ok(ev.rows.every((r) => !r.available));
});
