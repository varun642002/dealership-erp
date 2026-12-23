"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Select, Spinner, SubmitButton } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { ActionResult } from "@/lib/action";
import { runAndSaveForecast } from "@/app/(app)/forecasting/actions";

type Option = { id: number; name: string; group?: string };
type State = ActionResult<{ runId: number }> | null;

const HORIZONS = [1, 3, 6, 9, 12];

function Segmented({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string;
  value: string;
  options: { value: string; label: string; disabled?: boolean }[];
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex h-[38px] items-center gap-0.5 rounded-lg bg-stone-100 p-0.5">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled || o.disabled}
            onClick={() => onChange(o.value)}
            className={cn(
              "h-8 whitespace-nowrap rounded-md px-3 text-[13px] font-medium tabular-nums transition-colors duration-150 focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-50",
              on ? "bg-surface text-ink shadow-xs ring-1 ring-line" : "text-muted hover:text-ink",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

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

  const pickScope = (k: string) => {
    if (k === kind) return;
    const first = k === "category" ? categories[0] : products[0];
    if (!first) return;
    const next = `${k}:${first.id}`;
    setSel(next);
    go(next, h);
  };

  const horizons = HORIZONS.includes(Number(h)) ? HORIZONS : [...HORIZONS, Number(h)].sort((a, b) => a - b);

  return (
    <form action={action} className="relative">
      <input type="hidden" name="scope" value={kind} />
      <input type="hidden" name="id" value={selId} />
      <input type="hidden" name="horizon" value={h} />
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <div>
          <span className="mb-1.5 block text-label text-muted">Scope</span>
          <Segmented
            label="Forecast scope"
            value={kind}
            onChange={pickScope}
            options={[
              { value: "category", label: "Category", disabled: categories.length === 0 },
              { value: "product", label: "Product", disabled: products.length === 0 },
            ]}
          />
        </div>
        <div className="min-w-52 flex-1 sm:max-w-sm">
          <label htmlFor="f-sel" className="mb-1.5 block text-label text-muted">
            {kind === "category" ? "Category" : "Product"}
          </label>
          <Select
            id="f-sel"
            value={sel}
            onChange={(e) => {
              setSel(e.target.value);
              go(e.target.value, h);
            }}
          >
            {kind === "category"
              ? categories.map((c) => (
                  <option key={`c${c.id}`} value={`category:${c.id}`}>
                    {c.name}
                  </option>
                ))
              : Object.entries(parts).map(([group, list]) => (
                  <optgroup key={group} label={group || "Products"}>
                    {list.map((p) => (
                      <option key={`p${p.id}`} value={`product:${p.id}`}>
                        {p.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
          </Select>
        </div>
        <div>
          <span className="mb-1.5 block text-label text-muted">Horizon (months)</span>
          <Segmented
            label="Forecast horizon in months"
            value={h}
            onChange={(v) => {
              setH(v);
              go(sel, v);
            }}
            options={horizons.map((m) => ({ value: String(m), label: String(m) }))}
          />
        </div>
        <div className="flex h-[38px] items-center gap-3 sm:ml-auto">
          {loading && (
            <span className="flex items-center gap-1.5 text-small text-muted" role="status">
              <Spinner /> Loading forecast
            </span>
          )}
          {canRun && <SubmitButton pendingText="Running models...">Run forecast</SubmitButton>}
        </div>
      </div>
      {state && !state.ok && state.error && (
        <Alert tone="danger" className="mt-3">
          {state.error}
        </Alert>
      )}
      {loading && <div aria-hidden className="absolute -bottom-4 left-0 right-0 h-0.5 animate-pulse rounded-full bg-brand-500" />}
    </form>
  );
}
