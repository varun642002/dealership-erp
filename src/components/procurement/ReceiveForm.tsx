"use client";

import { useActionState, useState } from "react";
import { Button, Card, CardFooter, CardHeader, Input, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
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
    <form
      action={action}
      onSubmit={(e) => {
        if (!window.confirm("Receive this order into stock? It cannot be received twice.")) e.preventDefault();
      }}
    >
      <input type="hidden" name="poId" value={poId} />
      <input type="hidden" name="units" value={unitsJson} />
      <Card>
        <CardHeader
          title="Receive goods"
          description={serialized.length > 0 ? "Enter the identifying numbers for every serialized unit, then receive the order into stock." : "Confirm the delivery to add these items to stock."}
        />
        {plain.length > 0 && (
          <div className="border-b border-line-soft px-5 py-4">
            <p className="mb-2 text-label font-medium text-muted">Added to stock on receipt</p>
            <ul className="divide-y divide-line-soft rounded-lg border border-line-soft">
              {plain.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-3 px-3 py-2 text-body">
                  <span className="min-w-0 truncate">
                    <span className="font-mono text-small text-muted">{i.sku}</span> <span className="text-ink">{i.name}</span>
                  </span>
                  <span className="shrink-0 font-semibold tnum text-success-ink">+{i.qty}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {serialized.map((i) => (
          <div key={i.id} className="border-b border-line-soft last:border-b-0">
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 pb-1 pt-4">
              <p className="text-body font-medium text-ink">
                <span className="font-mono text-small font-normal text-muted">{i.sku}</span> {i.name}
              </p>
              <span className="text-small text-muted tnum">{i.qty} unit{i.qty === 1 ? "" : "s"} to record</span>
            </div>
            <Table dense>
              <THead>
                <TR>
                  <TH className="w-12">#</TH>
                  <TH>Chassis no. *</TH>
                  <TH>Engine no.</TH>
                  <TH>Serial no.</TH>
                  <TH className="w-28">Mfg year</TH>
                </TR>
              </THead>
              <TBody>
                {(units[i.id] ?? []).map((u, idx) => (
                  <TR key={idx}>
                    <TD className="text-muted tnum">{idx + 1}</TD>
                    <TD className="min-w-44">
                      <Input
                        placeholder="Required"
                        aria-label={`Unit ${idx + 1} chassis number`}
                        value={u.chassisNo}
                        onChange={(e) => set(i.id, idx, { chassisNo: e.target.value })}
                        required
                        maxLength={60}
                      />
                    </TD>
                    <TD className="min-w-44">
                      <Input
                        aria-label={`Unit ${idx + 1} engine number`}
                        value={u.engineNo}
                        onChange={(e) => set(i.id, idx, { engineNo: e.target.value })}
                        maxLength={60}
                      />
                    </TD>
                    <TD className="min-w-44">
                      <Input
                        aria-label={`Unit ${idx + 1} serial number`}
                        value={u.serialNo}
                        onChange={(e) => set(i.id, idx, { serialNo: e.target.value })}
                        maxLength={60}
                      />
                    </TD>
                    <TD className="min-w-28">
                      <Input
                        type="number"
                        aria-label={`Unit ${idx + 1} manufacturing year`}
                        value={u.mfgYear}
                        onChange={(e) => set(i.id, idx, { mfgYear: e.target.value })}
                        min={1990}
                        max={year + 1}
                        inputClassName="tnum"
                      />
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
        ))}
        {state && !state.ok && state.error && (
          <div className="px-5 py-4">
            <FormError state={state} />
          </div>
        )}
        <CardFooter className="justify-end">
          <Button type="submit" loading={pending}>
            {pending ? "Receiving..." : "Receive into stock"}
          </Button>
        </CardFooter>
      </Card>
    </form>
  );
}
