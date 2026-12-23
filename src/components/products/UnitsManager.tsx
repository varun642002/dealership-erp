"use client";

import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyRow, FormField, Input, Modal, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import type { Tone } from "@/components/ui";
import { addUnitAction, updateUnitAction } from "@/app/(app)/products/actions";
import { ActionForm } from "@/components/inventory/ActionForm";
import { FormError } from "@/components/inventory/FormMessage";
import { formatINR } from "@/lib/money";

export type UnitData = {
  id: number;
  serial_no: string | null;
  chassis_no: string;
  engine_no: string | null;
  mfg_year: number | null;
  status: "in_stock" | "reserved" | "sold" | "in_service";
  cost: number | null;
};

const STATUS: Record<UnitData["status"], { label: string; tone: Tone }> = {
  in_stock: { label: "In stock", tone: "green" },
  reserved: { label: "Reserved", tone: "amber" },
  sold: { label: "Sold", tone: "gray" },
  in_service: { label: "In service", tone: "blue" },
};

function UnitForm({ productId, unit, onDone }: { productId: number; unit?: UnitData; onDone: () => void }) {
  return (
    <ActionForm action={unit ? updateUnitAction : addUnitAction} onSuccess={onDone} className="space-y-4">
      {({ state, pending, fe }) => (
        <>
          {unit ? <input type="hidden" name="id" value={unit.id} /> : <input type="hidden" name="productId" value={productId} />}
          <FormField label="Chassis number" htmlFor="u-chassis" error={fe?.chassisNo}>
            <Input id="u-chassis" name="chassisNo" required maxLength={60} defaultValue={unit?.chassis_no} invalid={!!fe?.chassisNo} />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Engine number" htmlFor="u-engine" error={fe?.engineNo}>
              <Input id="u-engine" name="engineNo" maxLength={60} defaultValue={unit?.engine_no ?? ""} />
            </FormField>
            <FormField label="Serial number" htmlFor="u-serial" error={fe?.serialNo}>
              <Input id="u-serial" name="serialNo" maxLength={60} defaultValue={unit?.serial_no ?? ""} />
            </FormField>
            <FormField label="Manufacturing year" htmlFor="u-year" error={fe?.mfgYear}>
              <Input id="u-year" name="mfgYear" type="number" min={1990} max={2100} defaultValue={unit?.mfg_year ?? new Date().getFullYear()} invalid={!!fe?.mfgYear} />
            </FormField>
            <FormField label="Landed cost (INR)" htmlFor="u-cost" error={fe?.cost}>
              <Input id="u-cost" name="cost" inputMode="decimal" required defaultValue={unit ? String((unit.cost ?? 0) / 100) : ""} invalid={!!fe?.cost} />
            </FormField>
          </div>
          {!unit && <p className="text-xs text-stone-500">Adding a unit counts one more machine into stock.</p>}
          <FormError state={state} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onDone}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving..." : unit ? "Save unit" : "Add unit"}
            </Button>
          </div>
        </>
      )}
    </ActionForm>
  );
}

export function UnitsManager({
  productId,
  units,
  canEdit,
  showCost,
  warrantyMonths,
}: {
  productId: number;
  units: UnitData[];
  canEdit: boolean;
  showCost: boolean;
  warrantyMonths: number;
}) {
  const [mode, setMode] = useState<"add" | UnitData | null>(null);
  const close = () => setMode(null);
  const cols = 6 + (showCost ? 1 : 0) + (canEdit ? 1 : 0);

  return (
    <Card>
      <CardHeader
        title={`Machine units (${units.length})`}
        actions={
          canEdit && (
            <Button size="sm" onClick={() => setMode("add")}>
              <Plus size={14} /> Add unit
            </Button>
          )
        }
      />
      <Table>
        <THead>
          <tr>
            <TH>Chassis no.</TH>
            <TH>Engine no.</TH>
            <TH>Serial no.</TH>
            <TH>Year</TH>
            <TH>Status</TH>
            <TH>Warranty</TH>
            {showCost && <TH className="text-right">Cost</TH>}
            {canEdit && <TH />}
          </tr>
        </THead>
        <TBody>
          {units.length === 0 && <EmptyRow cols={cols}>No units registered. Add the chassis and engine numbers of each machine received.</EmptyRow>}
          {units.map((u) => (
            <TR key={u.id}>
              <TD className="font-medium text-stone-900">{u.chassis_no}</TD>
              <TD>{u.engine_no ?? "-"}</TD>
              <TD>{u.serial_no ?? "-"}</TD>
              <TD>{u.mfg_year ?? "-"}</TD>
              <TD>
                <Badge tone={STATUS[u.status].tone}>{STATUS[u.status].label}</Badge>
              </TD>
              <TD className="text-stone-600">{warrantyMonths ? `${warrantyMonths} months` : "None"}</TD>
              {showCost && <TD className="text-right tabular-nums">{formatINR(u.cost ?? 0)}</TD>}
              {canEdit && (
                <TD className="text-right">
                  <Button variant="ghost" size="sm" onClick={() => setMode(u)} aria-label={`Edit unit ${u.chassis_no}`}>
                    <Pencil size={14} />
                  </Button>
                </TD>
              )}
            </TR>
          ))}
        </TBody>
      </Table>
      <Modal open={mode !== null} onClose={close} title={mode === "add" ? "Add machine unit" : "Edit machine unit"}>
        {mode !== null && <UnitForm productId={productId} unit={mode === "add" ? undefined : mode} onDone={close} />}
      </Modal>
    </Card>
  );
}
