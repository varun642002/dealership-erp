"use client";

import { useActionState, useState } from "react";
import { Card, CardBody, CardHeader, Input, Button } from "@/components/ui";
import { receiveOrder } from "@/app/(app)/procurement/actions";
import { FormError, type ActionState } from "./shared";

export type ReceiveItem = { id: number; sku: string; name: string; qty: number; serialized: boolean };

type Unit = { chassisNo: string; serialNo: string; engineNo: string; mfgYear: string };

export function ReceiveForm({ poId, items, year }: { poId: number; items: ReceiveItem[]; year: number }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(receiveOrder, null);
  const [units, setUnits] = useState<Record<number, Unit[]>>(() =>
    Object.fromEntries(
      items.filter((i) => i.serialized).map((i) => [i.id, Array.from({ length: i.qty }, () => ({ chassisNo: "", serialNo: "", engineNo: "", mfgYear: String(year) }))]),
    ),
  );
  const set = (itemId: number, idx: number, p: Partial<Unit>) =>
    setUnits((u) => ({ ...u, [itemId]: u[itemId].map((x, i) => (i === idx ? { ...x, ...p } : x)) }));

  const unitsJson = JSON.stringify(
    items.filter((i) => i.serialized).flatMap((i) => (units[i.id] ?? []).map((u) => ({ itemId: i.id, ...u }))),
  );
  const serialized = items.filter((i) => i.serialized);
  const plain = items.filter((i) => !i.serialized);

  return (
    <Card>
      <CardHeader title="Receive goods" />
      <CardBody>
        <form
          action={action}
          className="space-y-4"
          onSubmit={(e) => {
            if (!window.confirm("Receive this order into stock? It cannot be received twice.")) e.preventDefault();
          }}
        >
          <input type="hidden" name="poId" value={poId} />
          <input type="hidden" name="units" value={unitsJson} />
          {plain.length > 0 && (
            <div>
              <p className="mb-1 text-sm font-medium text-stone-700">Added to stock on receipt</p>
              <ul className="space-y-1 text-sm text-stone-600">
                {plain.map((i) => (
                  <li key={i.id}>
                    {i.sku} - {i.name}: <strong className="text-stone-900">+{i.qty}</strong>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {serialized.map((i) => (
            <div key={i.id}>
              <p className="mb-2 text-sm font-medium text-stone-700">
                {i.sku} - {i.name}: enter serial / chassis / engine numbers for all {i.qty} unit(s)
              </p>
              <div className="space-y-2">
                {(units[i.id] ?? []).map((u, idx) => (
                  <div key={idx} className="grid gap-2 rounded-lg border border-stone-200 p-3 sm:grid-cols-12 sm:items-center">
                    <span className="text-xs font-medium text-stone-500 sm:col-span-1">#{idx + 1}</span>
                    <Input
                      className="sm:col-span-3"
                      placeholder="Chassis no. *"
                      aria-label={`Unit ${idx + 1} chassis number`}
                      value={u.chassisNo}
                      onChange={(e) => set(i.id, idx, { chassisNo: e.target.value })}
                      required
                      maxLength={60}
                    />
                    <Input
                      className="sm:col-span-3"
                      placeholder="Engine no."
                      aria-label={`Unit ${idx + 1} engine number`}
                      value={u.engineNo}
                      onChange={(e) => set(i.id, idx, { engineNo: e.target.value })}
                      maxLength={60}
                    />
                    <Input
                      className="sm:col-span-3"
                      placeholder="Serial no."
                      aria-label={`Unit ${idx + 1} serial number`}
                      value={u.serialNo}
                      onChange={(e) => set(i.id, idx, { serialNo: e.target.value })}
                      maxLength={60}
                    />
                    <Input
                      className="sm:col-span-2"
                      type="number"
                      placeholder="Year"
                      aria-label={`Unit ${idx + 1} manufacturing year`}
                      value={u.mfgYear}
                      onChange={(e) => set(i.id, idx, { mfgYear: e.target.value })}
                      min={1990}
                      max={year + 1}
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
          <FormError state={state} />
          <div className="flex justify-end">
            <Button type="submit" disabled={pending}>
              {pending ? "Receiving..." : "Receive into stock"}
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}
