"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Badge, Button, Card, CardBody, CardHeader, EmptyRow, SubmitButton, Table, TBody, TD, TH, THead, TR, type Tone } from "@/components/ui";
import type { ActionResult } from "@/lib/action";
import { formatNumber } from "@/lib/money";
import type { ReorderItem } from "@/lib/reorder/recommendations";
import { createPurchaseOrdersFromReorder } from "@/app/(app)/reorder/actions";

type State = ActionResult<{ orders: { id: number; no: string }[] }> | null;

const STATUS: Record<ReorderItem["status"], { label: string; tone: Tone; dot: string }> = {
  critical: { label: "Critical", tone: "red", dot: "bg-red-500" },
  reorder_soon: { label: "Reorder soon", tone: "amber", dot: "bg-amber-500" },
  sufficient: { label: "Sufficient", tone: "green", dot: "bg-brand-500" },
};

const n = (v: number, d = 1) => formatNumber(v, Number.isInteger(v) ? 0 : d);

function basisText(i: ReorderItem): string {
  if (i.basis === "product") return `the product's own sales history (${i.modelLabel}, ${i.activeMonths} active months)`;
  if (i.basis === "category_share")
    return `the ${i.category} category forecast (${i.modelLabel}) x this product's ${formatNumber(i.share * 100, 1)}% share of the last 12 months (only ${i.activeMonths} active months of its own history)`;
  return "no sales history, so demand is taken as 0";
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
    <Card className="mb-4">
      <CardHeader
        title={
          <span>
            Worked calculation: {i.name} <span className="font-normal text-stone-500">({i.sku})</span>
          </span>
        }
        actions={<Badge tone={STATUS[i.status].tone}>{STATUS[i.status].label}</Badge>}
      />
      <CardBody className="space-y-2 text-sm text-stone-700">
        <p><span className="font-medium">Forecast basis:</span> {basisText(i)}.</p>
        <ol className="list-decimal space-y-1.5 pl-5">
          <li>
            Monthly demand rate = <b>{n(i.forecastMonthly, 2)}</b> units (next month forecast {n(i.forecastNextMonth, 2)}; for lead times above 30 days the
            forecast months covered by the lead time are averaged).
          </li>
          <li>
            Demand over lead time = {n(i.forecastMonthly, 2)} x {i.leadTimeDays} / 30 = {n(i.forecastMonthly, 2)} x {n(leadMonths, 2)} = <b>{n(i.demandOverLead, 2)}</b>
          </li>
          <li>
            Target stock = demand over lead time + safety stock = {n(i.demandOverLead, 2)} + {i.safetyStock} = <b>{n(i.target, 2)}</b>
          </li>
          <li>
            Available = current stock + incoming (ordered, not received) = {i.stock} + {i.incoming} = <b>{i.available}</b>
          </li>
          <li>
            Recommended order = max(0, ceil(target - available)) = max(0, ceil({n(i.target, 2)} - {i.available})) = <b>{i.recommended}</b> unit{i.recommended === 1 ? "" : "s"}
          </li>
        </ol>
        <p className="rounded-lg bg-stone-50 px-3 py-2">{why}</p>
      </CardBody>
    </Card>
  );
}

export function ReorderTable({ items, canCreate }: { items: ReorderItem[]; canCreate: boolean }) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [explainId, setExplainId] = useState<number | null>(items.find((i) => i.status === "critical")?.productId ?? items[0]?.productId ?? null);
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

  return (
    <form action={action}>
      {explain && <Explain i={explain} />}
      <Card>
        <CardHeader
          title={`Recommendations (${items.length})`}
          actions={
            canCreate ? (
              <div className="flex items-center gap-3">
                <span className="text-xs text-stone-500">{picked.length} selected</span>
                {picked.length > 0 ? (
                  <SubmitButton pendingText="Creating...">Create purchase order(s)</SubmitButton>
                ) : (
                  <Button disabled>Create purchase order(s)</Button>
                )}
              </div>
            ) : undefined
          }
        />
        {state && !state.ok && state.error && (
          <p role="alert" className="mx-5 mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>
        )}
        <Table>
          <THead>
            <TR className="hover:bg-transparent">
              {canCreate && (
                <TH className="w-10">
                  <input
                    type="checkbox"
                    aria-label="Select all products that need ordering"
                    checked={allOn}
                    disabled={orderable.length === 0}
                    onChange={() => setSelected(allOn ? new Set() : new Set(orderable.map((i) => i.productId)))}
                  />
                </TH>
              )}
              <TH>Product</TH>
              <TH className="text-right">Stock</TH>
              <TH className="text-right">Incoming</TH>
              <TH className="text-right">Forecast / month</TH>
              <TH className="text-right">Lead time</TH>
              <TH className="text-right">Safety stock</TH>
              <TH className="text-right">Recommended</TH>
              <TH>Status</TH>
              <TH />
            </TR>
          </THead>
          <TBody>
            {items.length === 0 && <EmptyRow cols={canCreate ? 10 : 9}>No products match the filters.</EmptyRow>}
            {items.map((i) => (
              <TR key={i.productId} className={i.productId === explainId ? "bg-brand-50/60" : undefined}>
                {canCreate && (
                  <TD>
                    <input
                      type="checkbox"
                      name="productId"
                      value={i.productId}
                      aria-label={`Select ${i.name}`}
                      checked={selected.has(i.productId)}
                      disabled={i.recommended === 0}
                      onChange={() => toggle(i.productId)}
                    />
                  </TD>
                )}
                <TD>
                  <div className="font-medium text-stone-900">{i.name}</div>
                  <div className="text-xs text-stone-500">
                    {i.sku} - {i.category}
                    {i.supplierName ? ` - ${i.supplierName}` : " - no supplier"}
                  </div>
                </TD>
                <TD className="text-right tabular-nums">{i.stock}</TD>
                <TD className="text-right tabular-nums">{i.incoming}</TD>
                <TD className="text-right tabular-nums" title={`Next month ${n(i.forecastNextMonth, 2)}; basis ${i.basis}`}>
                  {n(i.forecastMonthly)}
                  {i.basis === "category_share" && <span className="ml-1 text-xs text-stone-400" title="Allocated from the category forecast">(share)</span>}
                </TD>
                <TD className="text-right tabular-nums">{i.leadTimeDays} d</TD>
                <TD className="text-right tabular-nums">{i.safetyStock}</TD>
                <TD className="text-right font-semibold tabular-nums">{i.recommended}</TD>
                <TD>
                  <Badge tone={STATUS[i.status].tone}>
                    <span className={`mr-1.5 inline-block h-2 w-2 rounded-full ${STATUS[i.status].dot}`} />
                    {STATUS[i.status].label}
                  </Badge>
                </TD>
                <TD>
                  <Button variant="ghost" size="sm" onClick={() => setExplainId(i.productId)}>
                    Explain
                  </Button>
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>
    </form>
  );
}
