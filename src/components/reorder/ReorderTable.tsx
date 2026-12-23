"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Calculator, PackageSearch } from "lucide-react";
import { Alert, Button, ButtonLink, EmptyRow, SlideOver, StatusBadge, SubmitButton, Table, TableCard, TBody, TD, TH, THead, TR } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { ActionResult } from "@/lib/action";
import { formatINR, formatNumber } from "@/lib/money";
import type { ReorderItem } from "@/lib/reorder/recommendations";
import { createPurchaseOrdersFromReorder } from "@/app/(app)/reorder/actions";
import { StockBar } from "./StockBar";

type State = ActionResult<{ orders: { id: number; no: string }[] }> | null;

const REC_TONE: Record<ReorderItem["status"], string> = {
  critical: "bg-danger-soft text-danger-ink",
  reorder_soon: "bg-warning-soft text-warning-ink",
  sufficient: "bg-stone-100 text-stone-600",
};

const n = (v: number, d = 1) => formatNumber(v, Number.isInteger(v) ? 0 : d);

function basisText(i: ReorderItem): string {
  if (i.basis === "product") return `the product's own sales history (${i.modelLabel}, ${i.activeMonths} active months)`;
  if (i.basis === "category_share")
    return `the ${i.category} category forecast (${i.modelLabel}) x this product's ${formatNumber(i.share * 100, 1)}% share of the last 12 months (only ${i.activeMonths} active months of its own history)`;
  return "no sales history, so demand is taken as 0";
}

function Step({ no, title, formula, result }: { no: number; title: string; formula: React.ReactNode; result: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-label font-semibold text-brand-800">{no}</span>
      <div className="min-w-0 flex-1">
        <p className="text-body font-medium text-ink">{title}</p>
        <p className="mt-1 break-words rounded-lg bg-surface-2 px-3 py-2 font-mono text-small leading-relaxed text-stone-700">{formula}</p>
        <p className="mt-1 text-body text-ink">
          = <b className="tabular-nums">{result}</b>
        </p>
      </div>
    </li>
  );
}

function Explain({ i }: { i: ReorderItem }) {
  const leadMonths = i.leadTimeDays / 30;
  const why =
    i.status === "critical"
      ? i.stock <= i.safetyStock
        ? `Critical because stock (${i.stock}) is at or below the safety stock (${i.safetyStock}).`
        : `Critical because stock + incoming (${i.available}) is below the demand expected during the lead time (${n(i.demandOverLead, 2)}).`
      : i.status === "reorder_soon"
        ? `Reorder soon because stock + incoming (${i.available}) covers the lead-time demand but is below the target (${n(i.target, 2)}).`
        : `Sufficient because stock + incoming (${i.available}) reaches the target (${n(i.target, 2)}).`;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={i.status} />
        <span className="text-small text-muted">
          {i.category} - {i.supplierName ?? "no supplier set"}
        </span>
      </div>
      <Alert tone={i.status === "critical" ? "danger" : i.status === "reorder_soon" ? "warning" : "success"}>{why}</Alert>
      <div>
        <p className="text-label text-muted">Forecast basis</p>
        <p className="mt-0.5 text-body text-ink">{basisText(i)}.</p>
      </div>
      <ol className="space-y-4">
        <Step
          no={1}
          title="Monthly demand rate"
          formula={
            <>
              next month forecast {n(i.forecastNextMonth, 2)}
              {i.leadTimeDays > 30 ? "; forecast months inside the lead time are averaged" : ""}
            </>
          }
          result={`${n(i.forecastMonthly, 2)} units / month`}
        />
        <Step
          no={2}
          title="Demand over lead time"
          formula={
            <>
              {n(i.forecastMonthly, 2)} x {i.leadTimeDays} / 30 = {n(i.forecastMonthly, 2)} x {n(leadMonths, 2)}
            </>
          }
          result={`${n(i.demandOverLead, 2)} units`}
        />
        <Step
          no={3}
          title="Target stock"
          formula={
            <>
              demand over lead time + safety stock = {n(i.demandOverLead, 2)} + {i.safetyStock}
            </>
          }
          result={`${n(i.target, 2)} units`}
        />
        <Step
          no={4}
          title="Available"
          formula={
            <>
              current stock + incoming (ordered, not received) = {i.stock} + {i.incoming}
            </>
          }
          result={`${i.available} units`}
        />
        <Step
          no={5}
          title="Recommended order"
          formula={
            <>
              max(0, ceil(target - available)) = max(0, ceil({n(i.target, 2)} - {i.available}))
            </>
          }
          result={`${i.recommended} unit${i.recommended === 1 ? "" : "s"}`}
        />
      </ol>
      <p className="text-small text-muted">
        Critical means stock is at or below the safety stock, or stock + incoming is below the lead-time demand. Reorder soon means stock + incoming is below the target.
      </p>
    </div>
  );
}

export function ReorderTable({ items, canCreate, toolbar }: { items: ReorderItem[]; canCreate: boolean; toolbar?: React.ReactNode }) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [explainId, setExplainId] = useState<number | null>(null);
  const [state, action] = useActionState<State, FormData>(createPurchaseOrdersFromReorder, null);

  useEffect(() => {
    if (state?.ok) router.push("/procurement/orders");
  }, [state, router]);

  const orderable = items.filter((i) => i.recommended > 0);
  const allOn = orderable.length > 0 && orderable.every((i) => selected.has(i.productId));
  const toggle = (id: number) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const explain = items.find((i) => i.productId === explainId) ?? null;
  const picked = items.filter((i) => selected.has(i.productId));
  const pickedUnits = picked.reduce((a, i) => a + i.recommended, 0);
  const pickedCost = picked.reduce((a, i) => a + i.recommended * i.unitCost, 0);
  const noSupplier = picked.filter((i) => i.supplierId === null).length;
  const suppliers = new Set(picked.filter((i) => i.supplierId !== null).map((i) => i.supplierId)).size;

  return (
    <>
      <TableCard toolbar={toolbar}>
        <form action={action}>
          {state && !state.ok && state.error && (
            <div className="border-b border-line-soft p-3 sm:px-4">
              <Alert tone="danger">{state.error}</Alert>
            </div>
          )}
          <Table>
            <THead>
              <tr>
                {canCreate && (
                  <TH className="w-10">
                    <input
                      type="checkbox"
                      className="size-4 cursor-pointer rounded accent-brand-600 disabled:cursor-not-allowed"
                      aria-label="Select all products that need ordering"
                      checked={allOn}
                      disabled={orderable.length === 0}
                      onChange={() => setSelected(allOn ? new Set() : new Set(orderable.map((i) => i.productId)))}
                    />
                  </TH>
                )}
                <TH>Product</TH>
                <TH>Status</TH>
                <TH>Stock vs target</TH>
                <TH numeric>Forecast / month</TH>
                <TH numeric>Lead time</TH>
                <TH numeric>Safety stock</TH>
                <TH numeric>Recommended</TH>
                <TH>
                  <span className="sr-only">Calculation</span>
                </TH>
              </tr>
            </THead>
            <TBody>
              {items.length === 0 && (
                <EmptyRow
                  cols={canCreate ? 9 : 8}
                  icon={<PackageSearch />}
                  title="No products match these filters"
                  action={
                    <ButtonLink href="/reorder" variant="secondary" size="sm">
                      Clear filters
                    </ButtonLink>
                  }
                >
                  Try a different status, category or search term.
                </EmptyRow>
              )}
              {items.map((i) => {
                const on = selected.has(i.productId);
                return (
                  <TR key={i.productId} className={on ? "bg-brand-50/60" : undefined}>
                    {canCreate && (
                      <TD>
                        <input
                          type="checkbox"
                          className="size-4 cursor-pointer rounded accent-brand-600 disabled:cursor-not-allowed disabled:opacity-40"
                          name="productId"
                          value={i.productId}
                          aria-label={`Select ${i.name}`}
                          title={i.recommended === 0 ? "Nothing to order for this product" : undefined}
                          checked={on}
                          disabled={i.recommended === 0}
                          onChange={() => toggle(i.productId)}
                        />
                      </TD>
                    )}
                    <TD>
                      <div className="font-medium text-ink">{i.name}</div>
                      <div className="text-small text-muted">
                        {i.sku} - {i.category} -{" "}
                        {i.supplierName ? i.supplierName : <span className="font-medium text-warning-ink">no supplier</span>}
                      </div>
                    </TD>
                    <TD>
                      <StatusBadge status={i.status} />
                    </TD>
                    <TD>
                      <StockBar stock={i.stock} incoming={i.incoming} target={i.target} status={i.status} />
                    </TD>
                    <TD numeric title={`Next month ${n(i.forecastNextMonth, 2)}; basis ${i.basis}`}>
                      {n(i.forecastMonthly)}
                      {i.basis === "category_share" && (
                        <span className="ml-1 text-small text-faint" title="Allocated from the category forecast">
                          (share)
                        </span>
                      )}
                    </TD>
                    <TD numeric>{i.leadTimeDays} d</TD>
                    <TD numeric>{i.safetyStock}</TD>
                    <TD numeric>
                      <span className={cn("inline-flex min-w-10 justify-center rounded-lg px-2.5 py-1 text-[15px] font-semibold tabular-nums", i.recommended > 0 ? REC_TONE[i.status] : "text-faint")}>
                        {i.recommended}
                      </span>
                    </TD>
                    <TD align="right">
                      <Button variant="ghost" size="sm" onClick={() => setExplainId(i.productId)} aria-label={`How the recommendation for ${i.name} was calculated`}>
                        <Calculator size={14} /> How
                      </Button>
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>

          {canCreate && items.length > 0 && picked.length === 0 && (
            <p className="border-t border-line-soft px-4 py-3 text-small text-muted">Tick the products you want to order to create draft purchase orders, one per supplier.</p>
          )}

          {canCreate && picked.length > 0 && (
            <div className="sticky bottom-4 z-10 mx-3 mb-3 mt-2 animate-fade-up">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-ink-800 px-4 py-3 text-white shadow-lg">
                <div className="min-w-0 flex-1 text-body">
                  <span className="font-semibold">{picked.length} selected</span>
                  <span className="text-white/70">
                    {" "}
                    - {formatNumber(pickedUnits)} units, about {formatINR(pickedCost)} at cost, {suppliers} supplier{suppliers === 1 ? "" : "s"}
                  </span>
                  {noSupplier > 0 && <span className="block text-small text-warning">{noSupplier} selected without a supplier. Assign one before ordering.</span>}
                </div>
                <button type="button" className="h-8 rounded-lg px-3 text-[13px] font-medium text-white/80 transition-colors hover:bg-white/10 hover:text-white" onClick={() => setSelected(new Set())}>
                  Clear selection
                </button>
                <SubmitButton pendingText="Creating...">Create purchase orders ({picked.length})</SubmitButton>
              </div>
            </div>
          )}
        </form>
      </TableCard>

      <SlideOver
        open={!!explain}
        onClose={() => setExplainId(null)}
        title="How this was calculated"
        description={explain ? `${explain.name} (${explain.sku})` : undefined}
        size="lg"
        footer={
          <Button variant="secondary" onClick={() => setExplainId(null)}>
            Close
          </Button>
        }
      >
        {explain && <Explain i={explain} />}
      </SlideOver>
    </>
  );
}
