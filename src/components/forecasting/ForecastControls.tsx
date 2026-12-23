"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Select, SubmitButton } from "@/components/ui";
import type { ActionResult } from "@/lib/action";
import { runAndSaveForecast } from "@/app/(app)/forecasting/actions";

type Option = { id: number; name: string; group?: string };
type State = ActionResult<{ runId: number }> | null;

export function ForecastControls({
  categories,
  products,
  scope,
  id,
  horizon,
  canRun,
}: {
  categories: Option[];
  products: Option[];
  scope: "category" | "product";
  id: number;
  horizon: number;
  canRun: boolean;
}) {
  const router = useRouter();
  const [sel, setSel] = useState(`${scope}:${id}`);
  const [h, setH] = useState(String(horizon));
  const [loading, startTransition] = useTransition();
  const [state, action] = useActionState<State, FormData>(runAndSaveForecast, null);
  const [kind, selId] = sel.split(":");

  useEffect(() => {
    if (state?.ok && state.data) router.push(`/forecasting?s=${sel}&h=${h}&run=${state.data.runId}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const go = (nextSel: string, nextH: string) => startTransition(() => router.push(`/forecasting?s=${nextSel}&h=${nextH}`));

  const parts = products.reduce<Record<string, Option[]>>((acc, p) => {
    (acc[p.group ?? ""] ??= []).push(p);
    return acc;
  }, {});

  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="scope" value={kind} />
      <input type="hidden" name="id" value={selId} />
      <div className="min-w-56 flex-1">
        <label htmlFor="f-sel" className="mb-1 block text-sm font-medium text-stone-700">Forecast for</label>
        <Select
          id="f-sel"
          value={sel}
          onChange={(e) => {
            setSel(e.target.value);
            go(e.target.value, h);
          }}
        >
          <optgroup label="Categories">
            {categories.map((c) => (
              <option key={`c${c.id}`} value={`category:${c.id}`}>{c.name}</option>
            ))}
          </optgroup>
          {Object.entries(parts).map(([group, list]) => (
            <optgroup key={group} label={`Products: ${group}`}>
              {list.map((p) => (
                <option key={`p${p.id}`} value={`product:${p.id}`}>{p.name}</option>
              ))}
            </optgroup>
          ))}
        </Select>
      </div>
      <div className="w-36">
        <label htmlFor="f-h" className="mb-1 block text-sm font-medium text-stone-700">Horizon</label>
        <Select
          id="f-h"
          name="horizon"
          value={h}
          onChange={(e) => {
            setH(e.target.value);
            go(sel, e.target.value);
          }}
        >
          {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
            <option key={m} value={m}>{m} month{m > 1 ? "s" : ""}</option>
          ))}
        </Select>
      </div>
      {canRun && <SubmitButton pendingText="Running models...">Run forecast</SubmitButton>}
      {loading && <span className="pb-2 text-xs text-stone-500">Loading...</span>}
      {state && !state.ok && state.error && (
        <p role="alert" className="w-full rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>
      )}
    </form>
  );
}
