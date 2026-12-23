import { requirePerm } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { toCsv } from "@/lib/forecasting/csv";
import { todayString } from "@/lib/forecasting/months";
import { getCategoryForecasts } from "@/lib/forecasting/summary";

export async function GET() {
  await requirePerm("forecast.view");
  const asOf = todayString();
  const rows = getCategoryForecasts(getDb(), { asOf, horizon: 3 });
  const months = rows.find((r) => r.model)?.months ?? [];
  const csv = toCsv(
    ["Category", "Type", "Months of history", "Units last 12 months", ...months.map((m) => `Forecast ${m}`), "Forecast total", "Best model", "MAE", "RMSE", "MAPE %"],
    rows.map((r) => [
      r.category,
      r.kind,
      r.historyMonths,
      r.last12,
      ...months.map((_, i) => (r.model ? r.forecast[i] : null)),
      r.model ? Math.round(r.total * 100) / 100 : null,
      r.model ? r.modelLabel : (r.warning ?? "no data"),
      r.mae === null ? null : Math.round(r.mae * 100) / 100,
      r.rmse === null ? null : Math.round(r.rmse * 100) / 100,
      r.mape === null ? null : Math.round(r.mape * 100) / 100,
    ]),
  );
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="forecast-report-${asOf}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
