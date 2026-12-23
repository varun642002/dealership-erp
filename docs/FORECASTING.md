# Demand forecasting and reorder

This file explains, in the order you would explain it in a viva: what is forecast, which models compete, how the winner is chosen, how the forecast becomes a reorder quantity, and what the limits are. Code is in `src/lib/forecasting/` and `src/lib/reorder/`; the pages are `/forecasting`, `/reports/forecast` and `/reorder`.

## 1. The question being answered

"How many units of this category or product will we sell in each of the next 1 to 12 months, and given that, how many should we order now?"

The model never sees money, only units. Everything is written from scratch in TypeScript (no statistics package), following the textbook equations of Hyndman and Athanasopoulos, "Forecasting: Principles and Practice", and Box-Jenkins.

## 2. The data

`getMonthlySeries` (`data.ts`) builds one series per scope (a category or a single product):

- units = `SUM(invoice_items.qty)` grouped by month of `invoices.date`;
- cancelled invoices are excluded;
- the series starts at the first month with a sale, is zero-filled for months with no sale, and ends at the last complete calendar month before today (on 22 Dec 2026 it ends at 2026-11; the running month is never used because it is partial).

A series needs at least 12 months (`MIN_HISTORY`) or no forecast is made and a warning is shown.

The demo history is synthetic. `src/lib/db/seed/sales.ts` generates 36 months (2024-01 to 2026-12) with a fixed random seed (`mulberry32`, seed 20240101), so every fresh database has the same data. Each category has a base level, an 8% yearly growth factor, noise, and a monthly seasonality curve based on the Indian crop calendar (tractors peak Jun to Sep, harvesting equipment peaks Feb to Apr and Oct to Dec, sprayers peak Jul to Oct). The seasonal pattern is therefore put in by the generator and the models are rediscovering it; the results show that the pipeline works, not that real dealers behave this way.

## 3. The five models

All take a series and a horizon and return non-negative numbers (negative forecasts are clamped to 0, because units cannot be negative). `m = 12` is the seasonal period.

| Id | Model | Idea | Fitting |
|---|---|---|---|
| `ma` | Moving average (3) | Forecast = mean of the last 3 months, held flat. The baseline every other model must beat. | none |
| `ses` | Simple exponential smoothing | `level_t = a*y_t + (1-a)*level_(t-1)`; forecast = last level, flat. | `a` grid-searched over 0.05, 0.10, ..., 0.95 by smallest one-step squared error on the training data |
| `holt_winters` | Holt-Winters, additive seasonal | Level, trend and 12 seasonal indices updated each month (equations below). | `a`, `b`, `g` grid-searched (8 x 5 x 6 values) by one-step squared error |
| `arima` | ARIMA(p,d,q) | Forecast from past values (AR) and past errors (MA) of a differenced series. | orders p, q in 0..2 (not both 2), d in 0..1: 16 candidates; best by AICc |
| `sarima` | Seasonal ARIMA (P,D,Q)12 | ARIMA with a seasonal part at lag 12. | 3 fixed specifications; best by AICc |

Holt-Winters equations (additive, `m = 12`):

```
level_t  = a (y_t - s_(t-m)) + (1 - a)(level_(t-1) + trend_(t-1))
trend_t  = b (level_t - level_(t-1)) + (1 - b) trend_(t-1)
s_t      = g (y_t - level_(t-1) - trend_(t-1)) + (1 - g) s_(t-m)
forecast(h) = level + h * trend + s_(n+h-m)
```

Why Holt-Winters suits this data: sales rise and fall with the sowing and harvest seasons, so a model with a seasonal term should beat one that only follows the recent level.

ARIMA in plain words: take differences of the series until it has no trend (`d`), then predict each value as a weighted sum of the previous `p` values and the previous `q` forecast errors. SARIMA does the same but also differences at lag 12 (`D`) and adds weights at lags 12 and 24 (`P`, `Q`). The three SARIMA specifications are (1,0,0)(1,1,0)12, (0,1,1)(0,1,1)12 (the Box-Jenkins "airline model") and (1,1,0)(0,1,1)12.

Fallbacks and minimum lengths:

| Situation | What happens |
|---|---|
| Holt-Winters with fewer than 24 points | falls back to Holt's linear-trend method (reported in the model's parameters as `fallback: holt`) |
| Holt with fewer than 4 points | falls back to SES |
| ARIMA with fewer than 12 points | unavailable for that fold |
| SARIMA with fewer than 25 points | unavailable for that fold |

A model that cannot be fitted on the final hold-out fold is not a candidate and is shown as unavailable.

### How ARIMA / SARIMA are fitted (the simplified part)

Parameters are found by minimising the conditional sum of squares (CSS): the sum of squared one-step errors, with errors before the start of the data assumed to be 0. The minimiser is a hand-written Nelder-Mead simplex search (`optimize.ts`), run twice (second run with a smaller step to polish). Candidates are scored by AICc computed from the CSS errors (a score that penalises extra parameters, with a small-sample correction). Parameter sets that are not stationary or invertible are rejected. The forecast is generated recursively with future errors set to 0, the mean is added back if no differencing was used, and the differencing is undone.

## 4. Evaluation: rolling-origin hold-out

A model must be judged on data it has not seen. `evaluate.ts` does this:

1. Pick an origin T. Train the model on months before T only. Ask it to predict the next `testSize` months. Compare with what was really sold.
2. `testSize` = 6 months (fewer if the series is short: `min(6, floor(n/3))`).
3. Fold 0 is the plain hold-out: train on everything except the last 6 months, test on those 6.
4. Earlier origins are added, 3 months apart, up to 3 folds in total, but only while the training part is at least 24 months, so seasonal models always see two full years.
5. The errors of all folds are pooled and the metrics are computed once on the pooled list.

Example: a series of 35 months (Jan 2024 to Nov 2026) has fold training lengths 29 and 26; a third fold would train on 23 months, which is below 24, so there are 2 folds and 12 test points. A series of 30 months gets 1 fold (train on 24, test on 6). A series needs at least 12 months overall to be forecast at all, and a very short series can end up with no folds ("Not enough history to evaluate").

Once a model is selected, every model is refitted on the full history and the forecast comes from that refit.

## 5. Error measures

Let `a_i` be the actual units and `f_i` the forecast for test month `i`, for `n` pooled test months.

```
MAE   = (1/n) * sum |a_i - f_i|
RMSE  = sqrt( (1/n) * sum (a_i - f_i)^2 )
MAPE  = (100/k) * sum |a_i - f_i| / a_i       over the k months with a_i > 0
```

- MAE: average miss in units. Easy to explain.
- RMSE: also in units, but squaring makes big misses count more, so it prefers a model that avoids large mistakes (important for stock-outs).
- MAPE: average miss as a percentage of actual sales. Months with zero actual sales are skipped (percentage of zero is undefined) and counted as `mapeSkipped`; if every actual is 0, MAPE is empty. Small months inflate MAPE, which is one reason it is not used to choose the model.
- The code also computes sMAPE = `(100/n) * sum 2|a-f| / (|a|+|f|)` (a month with `a = f = 0` counts as a perfect forecast). It is shown alongside the others and is not used for selection.

Worked example. Actual = [10, 20], forecast = [12, 15]. Errors are 2 and 5.

```
MAE  = (2 + 5) / 2            = 3.5
RMSE = sqrt((4 + 25) / 2)     = sqrt(14.5) = 3.81
MAPE = 100 * (2/10 + 5/20)/2  = 22.5 %
```

## 6. Model selection rule

`selectBestModel`: among available models, the one with the lowest pooled RMSE wins; if RMSE is equal (within 1e-9, relative), the lower MAE wins; if still tied, the earlier model in the list wins (order: moving average, SES, Holt-Winters, ARIMA, SARIMA). The moving average is always a candidate, so the chosen model is by construction no worse on RMSE than the naive baseline on the hold-out data.

Each saved forecast run stores one row per model in `forecast_results` (MAE, RMSE, MAPE, the forecast, the fitted parameters, and which one was selected) and one row in `forecast_runs`.

Results for the same series, horizon, date and sales data are cached in memory; the cache key includes a fingerprint of the invoices, so recording or cancelling a sale makes the next view recompute (`summary.ts`). One full evaluation of five models takes a fraction of a second per series (the tests assert under 1 s).

## 7. From forecast to reorder quantity

`/reorder` gives every active product a recommended order quantity and a traffic light (`reorder/formula.ts`).

Inputs per product:

| Input | Source |
|---|---|
| forecast per month | forecast of the selected model, averaged over the months the lead time spans: `ceil(leadTimeDays / 30)` months, at least 1 (for a lead time of 30 days or less this is just next month's forecast) |
| lead time (days) | `products.lead_time_days` |
| safety stock | `products.safety_stock` |
| stock | `products.stock_qty` |
| incoming | sum of `qty` on purchase orders with status `ordered` |

Formula:

```
demandOverLead = forecastMonthly * leadTimeDays / 30
target         = demandOverLead + safetyStock
available      = stock + incoming
recommended    = max(0, ceil(target - available))
```

Meaning: while we wait for the delivery we expect to sell `demandOverLead`; we also want the safety buffer left when it arrives, so the position we want is `target`; we already have `available`; the gap is what to order, rounded up to whole units.

Worked example: forecast 35 per month, lead time 30 days, safety stock 5, stock 12, incoming 5 (this is a test in `tests/reorder.test.ts`).

```
demandOverLead = 35 * 30 / 30 = 35
target         = 35 + 5       = 40
available      = 12 + 5       = 17
recommended    = ceil(40 - 17) = 23
```

Traffic light:

| Status | Rule | Reading |
|---|---|---|
| Critical (red) | `stock <= safetyStock` OR `available < demandOverLead` | already inside the safety buffer, or even an on-time delivery will not cover the demand during the wait |
| Reorder soon (amber) | not critical, and `available < target` | covers the wait but not the safety buffer on top |
| Sufficient (green) | otherwise | nothing needed now |

The `stock <= safetyStock` test only counts if the product has a safety stock above 0 or some forecast demand, so an item that never sells and has no buffer is not shown red forever at zero stock.

In the example above `available` (17) is below `demandOverLead` (35), so the product is critical and 23 units are recommended. Another case, computed with the same rules: forecast 10 per month, lead time 30 days, safety stock 5, stock 12, incoming 0 gives demandOverLead 10, target 15, available 12, so it is reorder soon with 3 recommended.

Which forecast feeds a product (`reorder/recommendations.ts`):

| Product history | Forecast used |
|---|---|
| 12 or more months with sales | the product's own series, forecast by the best model |
| fewer months, but some sales | the category forecast times the product's share of category units over the last 12 months (share capped at 1) |
| no sales | zero demand |

The forecast horizon used is 3 months, raised to cover the longest lead time among products (capped at 12). From the reorder page, selected products become draft purchase orders, one per supplier, with the recommended quantity recomputed on the server. See [ARCHITECTURE.md](ARCHITECTURE.md) for what happens to the order afterwards.

Separate from this, the stock pages use a simpler status that does not involve the forecast: critical if `stock <= safety stock`, low if `stock <= reorder level`, otherwise ok.

## 8. Limitations (say these before the examiner does)

- ARIMA and SARIMA are simplified, educational versions. They use conditional sum of squares with a Nelder-Mead search, not exact maximum likelihood, with pre-sample values taken as 0; no drift term when differencing; only a small fixed grid of orders is tried and the winner is picked by AICc from CSS errors. Results will not match statsmodels or R exactly.
- The history is synthetic and generated with seasonality built in. Accuracy numbers on it say the code works, not how accurate the system would be for a real dealership.
- No prediction intervals. The forecast is a single number per month. The charts show a band based on RMSE, which is a rough indication of typical error and not a confidence interval.
- The validation window is short (about 6 to 12 test points), so the choice between close models is noisy.
- Only past unit sales are used. Rainfall, monsoon timing, crop prices, subsidy schemes, festivals and stock-outs (which hide demand) are not inputs. Lost sales are not recorded, so history is sales, not demand.
- Very sparse products fall back to a share of their category forecast, which assumes the product keeps its recent share.
- Lead time and safety stock are fixed numbers on the product. The formula does not compute the safety stock from forecast error.
- Because the seed data ends in Dec 2026, running the app on a later date without new invoices makes the series end with zero months, which pulls the forecast down.
