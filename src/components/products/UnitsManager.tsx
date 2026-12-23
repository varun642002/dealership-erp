"use client";

import { useState } from "react";
import { Pencil, Plus, Tractor } from "lucide-react";
import { Button, EmptyState, FormField, Input, Modal, StatusBadge, Table, TableCard, TBody, TD, TH, THead, TR, Toolbar } from "@/components/ui";
import type { Tone } from "@/components/ui";
import { addUnitAction, updateUnitAction } from "@/app/(app)/products/actions";
import { ActionForm } from "@/components/inventory/ActionForm";
import { FormActions } from "@/components/inventory/FormActions";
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
  in_stock: { label: "In stock", tone: "success" },
  reserved: { label: "Reserved", tone: "warning" },
  sold: { label: "Sold", tone: "neutral" },
  in_service: { label: "In service", tone: "info" },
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
            <FormField label="Landed cost" htmlFor="u-cost" error={fe?.cost}>
              <Input id="u-cost" name="cost" inputMode="decimal" prefix="₹" required defaultValue={unit ? String((unit.cost ?? 0) / 100) : ""} invalid={!!fe?.cost} />
            </FormField>
          </div>
          {!unit && <p className="text-small text-muted">Adding a unit counts one more machine into stock.</p>}
          <FormError state={state} />
          <FormActions variant="modal">
            <Button variant="secondary" onClick={onDone}>
              Cancel
            </Button>
            <Button type="submit" loading={pending}>
              {pending ? "Saving..." : unit ? "Save unit" : "Add unit"}
            </Button>
          </FormActions>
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
  const available = units.filter((u) => u.status === "in_stock").length;

  return (
    <>
      <TableCard
        toolbar={
          <Toolbar className="justify-between">
            <div>
              <h2 className="text-section text-ink">Machine units ({units.length})</h2>
              <p className="text-small text-muted">{available} available to sell, each tracked by chassis and engine number.</p>
            </div>
            {canEdit && (
              <Button size="sm" onClick={() => setMode("add")}>
                <Plus size={14} /> Add unit
              </Button>
            )}
          </Toolbar>
        }
      >
        {units.length === 0 ? (
          <EmptyState
            icon={<Tractor />}
            title="No units registered"
            description="Add the chassis and engine number of each machine received so it can be sold and tracked."
            action={
              canEdit ? (
                <Button size="sm" onClick={() => setMode("add")}>
                  <Plus size={14} /> Add unit
                </Button>
              ) : undefined
            }
          />
        ) : (
          <Table>
            <THead>
              <tr>
                <TH>Chassis no.</TH>
                <TH>Engine no.</TH>
                <TH>Serial no.</TH>
                <TH>Year</TH>
                <TH>Status</TH>
                <TH>Warranty</TH>
                {showCost && <TH numeric>Cost</TH>}
                {canEdit && <TH />}
              </tr>
            </THead>
            <TBody>
              {units.map((u) => (
                <TR key={u.id}>
                  <TD className="font-medium text-ink">{u.chassis_no}</TD>
                  <TD>{u.engine_no ?? "-"}</TD>
                  <TD>{u.serial_no ?? "-"}</TD>
                  <TD>{u.mfg_year ?? "-"}</TD>
                  <TD>
                    <StatusBadge status={u.status} label={STATUS[u.status].label} tone={STATUS[u.status].tone} />
                  </TD>
                  <TD className="text-muted">{warrantyMonths ? `${warrantyMonths} months` : "None"}</TD>
                  {showCost && <TD numeric>{formatINR(u.cost ?? 0)}</TD>}
                  {canEdit && (
                    <TD numeric>
                      <Button variant="ghost" size="sm" iconOnly onClick={() => setMode(u)} aria-label={`Edit unit ${u.chassis_no}`}>
                        <Pencil size={14} />
                      </Button>
                    </TD>
                  )}
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </TableCard>
      <Modal open={mode !== null} onClose={close} title={mode === "add" ? "Add machine unit" : "Edit machine unit"}>
        {mode !== null && <UnitForm productId={productId} unit={mode === "add" ? undefined : mode} onDone={close} />}
      </Modal>
    </>
  );
}
