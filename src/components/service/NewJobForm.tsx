"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, ButtonLink, Card, FormField, Input, Select, SubmitButton, Textarea } from "@/components/ui";
import { StickyActions } from "@/components/crm/FormParts";
import type { ActionResult } from "@/lib/action";
import { JOB_TYPES, TYPE_LABELS } from "@/lib/service/constants";
import { createJobAction } from "@/app/(app)/service/jobs/actions";
import { formatDate } from "@/lib/dates";

type State = ActionResult<{ id: number; jobNo: string }> | null;

export type UnitOption = {
  id: number;
  chassis_no: string;
  product_name: string;
  warranty_end: string | null;
  open_job: string | null;
};

export function NewJobForm({
  customerId,
  units,
  technicians,
  today,
  defaultUnitId,
}: {
  customerId: number;
  units: UnitOption[];
  technicians: { id: number; name: string }[];
  today: string;
  defaultUnitId: number | null;
}) {
  const router = useRouter();
  const [state, action] = useActionState<State, FormData>(createJobAction, null);
  const [unitId, setUnitId] = useState<string>(defaultUnitId ? String(defaultUnitId) : units.length > 0 ? "" : "manual");
  const [type, setType] = useState<string>("paid");
  const fe = state?.fieldErrors;
  const created = state?.ok ? state.data : undefined;

  useEffect(() => {
    if (created) router.push(`/service/jobs/${created.id}`);
  }, [created, router]);

  const unit = units.find((u) => String(u.id) === unitId);
  const underWarranty = !!unit?.warranty_end && unit.warranty_end >= today;
  const manual = unitId === "manual";

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="customerId" value={customerId} />

      <Card title="Machine" description="Pick a machine bought from us, or enter another make.">
        <div className="space-y-4">
          <FormField label="Machine" htmlFor="unit" error={fe?.machineUnitId} required>
            <Select
              id="unit"
              name={manual ? "unitPick" : "machineUnitId"}
              value={unitId}
              onChange={(e) => {
                setUnitId(e.target.value);
                const next = units.find((u) => String(u.id) === e.target.value);
                if (type === "warranty" && !(next?.warranty_end && next.warranty_end >= today)) setType("paid");
              }}
            >
              <option value="" disabled>
                Select a machine
              </option>
              {units.map((u) => (
                <option key={u.id} value={u.id} disabled={!!u.open_job}>
                  {u.product_name} - {u.chassis_no}
                  {u.open_job ? ` (open job ${u.open_job})` : ""}
                </option>
              ))}
              <option value="manual">Other machine (enter details)</option>
            </Select>
          </FormField>

          {manual && (
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Machine model" htmlFor="model" error={fe?.machineModel} required>
                <Input id="model" name="machineModel" maxLength={120} placeholder="e.g. Swaraj 744 FE" required />
              </FormField>
              <FormField label="Registration / serial no." htmlFor="reg" error={fe?.registrationNo} optional>
                <Input id="reg" name="registrationNo" maxLength={60} placeholder="e.g. TN 30 AB 1234" />
              </FormField>
            </div>
          )}
          {!manual && (
            <FormField label="Registration no." htmlFor="reg" error={fe?.registrationNo} optional>
              <Input id="reg" name="registrationNo" maxLength={60} placeholder="e.g. TN 30 AB 1234" />
            </FormField>
          )}

          {unit && underWarranty && (
            <Alert tone="success">
              This machine is under warranty until {formatDate(unit.warranty_end)}. Choose &quot;Warranty claim&quot; to waive charges.
            </Alert>
          )}
        </div>
      </Card>

      <Card title="Problem and assignment" description="What the customer reports and who will work on it.">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <FormField label="Problem reported" htmlFor="complaint" error={fe?.complaint} required>
              <Textarea id="complaint" name="complaint" rows={4} maxLength={1000} required placeholder="What does the customer report?" />
            </FormField>
          </div>
          <FormField
            label="Job type"
            htmlFor="type"
            error={fe?.type}
            hint={type === "warranty" ? "Labour and parts are not charged." : type === "free_service" ? "Labour is not charged." : undefined}
          >
            <Select id="type" name="type" value={type} onChange={(e) => setType(e.target.value)}>
              {JOB_TYPES.map((t) => (
                <option key={t} value={t} disabled={t === "warranty" && !underWarranty}>
                  {TYPE_LABELS[t]}
                  {t === "warranty" && !underWarranty ? " (needs active warranty)" : ""}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Technician" htmlFor="tech" error={fe?.technicianId} optional>
            <Select id="tech" name="technicianId" defaultValue="">
              <option value="">Assign later</option>
              {technicians.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          </FormField>
        </div>
      </Card>

      {state && !state.ok && state.error && <Alert tone="danger">{state.error}</Alert>}
      <StickyActions>
        <ButtonLink href="/service/jobs" variant="ghost">
          Cancel
        </ButtonLink>
        <SubmitButton pendingText="Creating...">Create job card</SubmitButton>
      </StickyActions>
    </form>
  );
}
