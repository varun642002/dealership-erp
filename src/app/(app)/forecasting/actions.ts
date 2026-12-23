"use server";

import { z } from "zod";
import { defineAction } from "@/lib/action";
import { UserError } from "@/lib/errors";
import { getScopeName } from "@/lib/forecasting/data";
import { runForecast } from "@/lib/forecasting/run";
import { saveForecastRun } from "@/lib/forecasting/store";
import { zId } from "@/lib/validation";

const schema = z.object({
  scope: z.enum(["category", "product"]),
  id: zId,
  horizon: z.coerce.number().int().min(1, "Choose 1 to 12 months").max(12, "Choose 1 to 12 months"),
});

/** Runs the five-model evaluation for one category/product and stores the run + per-model results. */
export const runAndSaveForecast = defineAction(
  "forecast.run",
  schema,
  ({ db, user, input, audit }) => {
    const name = getScopeName(db, input.scope, input.id);
    if (!name) throw new UserError("That category or product no longer exists.");
    const run = runForecast(db, { scope: input.scope, id: input.id, horizon: input.horizon });
    if (!run.selected) throw new UserError(run.warning ?? "Not enough sales history to forecast.");
    const runId = saveForecastRun(db, run, user.id);
    audit({
      action: "forecast.run",
      entity: "forecast_run",
      entityId: runId,
      detail: { scope: input.scope, id: input.id, name, horizon: input.horizon, model: run.selected },
    });
    return { runId };
  },
  { revalidate: ["/forecasting"] },
);
