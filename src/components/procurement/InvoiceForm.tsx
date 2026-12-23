"use client";

import { useActionState, useState } from "react";
import { Button, FormField, Input, Modal, Select, SubmitButton } from "@/components/ui";
import { recordInvoice } from "@/app/(app)/procurement/actions";
import { formatINR } from "@/lib/money";
import { DialogActions, FormError, useOnSuccess, type ActionState } from "./shared";

export type BillablePo = { id: number; no: string; supplier_name: string; total: number; billed: number; paid: number; status: string };

function Form({ pos, initialPoId, today, onClose }: { pos: BillablePo[]; initialPoId: number | null; today: string; onClose: () => void }) {
  const [state, action] = useActionState<ActionState, FormData>(recordInvoice, null);
  useOnSuccess(state, onClose);
  const [poId, setPoId] = useState(initialPoId && pos.some((p) => p.id === initialPoId) ? String(initialPoId) : "");
  const po = pos.find((p) => String(p.id) === poId);
  const fe = state?.fieldErrors;
  return (
    <form action={action} className="space-y-4">
      <FormField label="Purchase order" htmlFor="inv-po" error={fe?.poId} required>
        <Select id="inv-po" name="poId" value={poId} onChange={(e) => setPoId(e.target.value)} required>
          <option value="" disabled>
            Select a purchase order
          </option>
          {pos.map((p) => (
            <option key={p.id} value={p.id}>
              {p.no} - {p.supplier_name} ({formatINR(p.total)}, {p.status})
            </option>
          ))}
        </Select>
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Supplier invoice no." htmlFor="inv-no" error={fe?.supplierInvoiceNo}>
          <Input id="inv-no" name="supplierInvoiceNo" required maxLength={60} invalid={!!fe?.supplierInvoiceNo} />
        </FormField>
        <FormField label="Invoice date" htmlFor="inv-date" error={fe?.date}>
          <Input id="inv-date" name="date" type="date" defaultValue={today} max={today} required />
        </FormField>
      </div>
      <FormField label="Invoice amount" htmlFor="inv-amt" error={fe?.amount} hint={po ? `Order total ${formatINR(po.total)}` : undefined} required>
        <Input
          key={poId}
          id="inv-amt"
          name="amount"
          type="number"
          min="0.01"
          step="0.01"
          prefix="₹"
          inputClassName="tnum"
          defaultValue={po ? (po.total / 100).toFixed(2) : ""}
          required
          invalid={!!fe?.amount}
        />
      </FormField>
      <FormError state={state} />
      <DialogActions>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <SubmitButton>Record invoice</SubmitButton>
      </DialogActions>
    </form>
  );
}

export function InvoiceButton({
  pos,
  today,
  initialPoId = null,
  label = "Record supplier invoice",
  variant = "primary",
  size = "md",
}: {
  pos: BillablePo[];
  today: string;
  initialPoId?: number | null;
  label?: string;
  variant?: "primary" | "secondary";
  size?: "sm" | "md";
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant={variant} size={size} onClick={() => setOpen(true)} disabled={pos.length === 0}>
        {label}
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Record supplier invoice" description="Log the bill the supplier sent against a purchase order.">
        <Form pos={pos} initialPoId={initialPoId} today={today} onClose={() => setOpen(false)} />
      </Modal>
    </>
  );
}
