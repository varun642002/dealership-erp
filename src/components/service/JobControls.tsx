"use client";

import { useActionState, useEffect, useRef } from "react";
import { Alert, Button, FormField, Input, Select, SubmitButton, Textarea } from "@/components/ui";
import type { ActionResult } from "@/lib/action";
import { STATUS_LABELS, type JobStatus } from "@/lib/service/constants";
import {
  addPartAction,
  assignTechnicianAction,
  changeStatusAction,
  removePartAction,
  saveInspectionAction,
  saveLabourAction,
} from "@/app/(app)/service/jobs/actions";
import { formatINR } from "@/lib/money";

type State = ActionResult<unknown> | null;

function Msg({ state }: { state: State }) {
  if (!state) return null;
  if (!state.ok && state.error) {
    return <Alert tone="danger">{state.error}</Alert>;
  }
  if (state.ok) return <p className="text-small font-medium text-success-ink">Saved.</p>;
  return null;
}

export function StatusForm({ jobId, next }: { jobId: number; next: JobStatus[] }) {
  const [state, action] = useActionState<State, FormData>(changeStatusAction, null);
  if (next.length === 0) return <p className="text-body text-muted">This job is closed. No further status changes.</p>;
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={jobId} />
      <FormField label="Note (optional)" htmlFor="status-note">
        <Input id="status-note" name="note" maxLength={300} placeholder="e.g. Waiting for hydraulic pump from supplier" />
      </FormField>
      <div className="flex flex-wrap gap-2">
        {next.map((s, i) => (
          <Button key={s} type="submit" name="to" value={s} variant={i === 0 ? "primary" : "secondary"}>
            Move to {STATUS_LABELS[s]}
          </Button>
        ))}
      </div>
      <Msg state={state} />
    </form>
  );
}

export function InspectionForm({ jobId, defaultValue }: { jobId: number; defaultValue: string }) {
  const [state, action] = useActionState<State, FormData>(saveInspectionAction, null);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={jobId} />
      <FormField label="Inspection details" htmlFor="insp" error={state?.fieldErrors?.details}>
        <Textarea id="insp" name="details" rows={4} defaultValue={defaultValue} maxLength={2000} placeholder="Findings, faults noted, work to be done" />
      </FormField>
      <div className="flex items-center gap-3">
        <SubmitButton variant="secondary">Save inspection</SubmitButton>
        <Msg state={state} />
      </div>
    </form>
  );
}

export function LabourForm({ jobId, labour }: { jobId: number; labour: number }) {
  const [state, action] = useActionState<State, FormData>(saveLabourAction, null);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={jobId} />
      <FormField label="Labour charges" htmlFor="labour" error={state?.fieldErrors?.labour}>
        <Input id="labour" name="labour" type="number" inputMode="decimal" min={0} step="0.01" defaultValue={labour / 100} required prefix="₹" />
      </FormField>
      <div className="flex items-center gap-3">
        <SubmitButton variant="secondary">Save labour</SubmitButton>
        <Msg state={state} />
      </div>
    </form>
  );
}

export function TechnicianForm({
  jobId,
  current,
  technicians,
}: {
  jobId: number;
  current: number | null;
  technicians: { id: number; name: string }[];
}) {
  const [state, action] = useActionState<State, FormData>(assignTechnicianAction, null);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={jobId} />
      <FormField label="Technician" htmlFor="tech" error={state?.fieldErrors?.technicianId}>
        <Select id="tech" name="technicianId" defaultValue={current ?? ""}>
          <option value="">Unassigned</option>
          {technicians.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </Select>
      </FormField>
      <div className="flex items-center gap-3">
        <SubmitButton variant="secondary">Assign</SubmitButton>
        <Msg state={state} />
      </div>
    </form>
  );
}

export function AddPartForm({
  jobId,
  parts,
  covered,
}: {
  jobId: number;
  parts: { id: number; sku: string; name: string; stock_qty: number; base_price: number }[];
  covered: boolean;
}) {
  const [state, action] = useActionState<State, FormData>(addPartAction, null);
  const ref = useRef<HTMLFormElement>(null);
  const ok = state?.ok === true;
  useEffect(() => {
    if (ok) ref.current?.reset();
  }, [ok, state]);
  return (
    <form ref={ref} action={action} className="space-y-3">
      <input type="hidden" name="jobId" value={jobId} />
      <div className="grid gap-3 sm:grid-cols-[1fr_6rem]">
        <FormField label="Spare part" htmlFor="part" error={state?.fieldErrors?.productId}>
          <Select id="part" name="productId" required defaultValue="">
            <option value="" disabled>
              Select a part
            </option>
            {parts.map((p) => (
              <option key={p.id} value={p.id} disabled={p.stock_qty <= 0}>
                {p.name} ({p.sku}) - {p.stock_qty} in stock - {covered ? "covered" : formatINR(p.base_price)}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label="Qty" htmlFor="qty" error={state?.fieldErrors?.qty}>
          <Input id="qty" name="qty" type="number" min={1} step={1} defaultValue={1} required />
        </FormField>
      </div>
      <div className="flex items-center gap-3">
        <SubmitButton variant="secondary" pendingText="Adding...">
          Add part
        </SubmitButton>
        <Msg state={state} />
      </div>
    </form>
  );
}

export function RemovePartButton({ jobId, partId }: { jobId: number; partId: number }) {
  const [state, action] = useActionState<State, FormData>(removePartAction, null);
  return (
    <form action={action} className="inline">
      <input type="hidden" name="jobId" value={jobId} />
      <input type="hidden" name="partId" value={partId} />
      <SubmitButton variant="ghost" size="sm" pendingText="Removing..." className="text-danger-ink hover:bg-danger-soft">
        Remove
      </SubmitButton>
      {state && !state.ok && state.error && (
        <span role="alert" className="ml-2 text-label text-danger-ink">
          {state.error}
        </span>
      )}
    </form>
  );
}
