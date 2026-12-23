"use client";

import { useActionState, useState } from "react";
import { Button, FormField, Input, Modal, Select, SubmitButton } from "@/components/ui";
import { recordPayment } from "@/app/(app)/procurement/actions";
import { formatINR } from "@/lib/money";
import { DialogActions, FormError, useOnSuccess, type ActionState } from "./shared";

function PayForm({ poId, balance, today, onClose }: { poId: number; balance: number; today: string; onClose: () => void }) {
  const [state, action] = useActionState<ActionState, FormData>(recordPayment, null);
  useOnSuccess(state, onClose);
  const fe = state?.fieldErrors;
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="poId" value={poId} />
      <div className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface-2 px-3.5 py-3">
        <span className="text-body text-muted">Outstanding on this order</span>
        <span className="text-section tnum text-ink">{formatINR(balance)}</span>
      </div>
      <FormField label="Amount" htmlFor={`pay-amt-${poId}`} error={fe?.amount} required>
        <Input id={`pay-amt-${poId}`} name="amount" type="number" min="0.01" step="0.01" prefix="₹" inputClassName="tnum" defaultValue={(balance / 100).toFixed(2)} required invalid={!!fe?.amount} />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Mode" htmlFor={`pay-mode-${poId}`} error={fe?.mode}>
          <Select id={`pay-mode-${poId}`} name="mode" defaultValue="bank">
            <option value="bank">Bank transfer</option>
            <option value="cheque">Cheque</option>
            <option value="upi">UPI</option>
            <option value="cash">Cash</option>
          </Select>
        </FormField>
        <FormField label="Date" htmlFor={`pay-date-${poId}`} error={fe?.date}>
          <Input id={`pay-date-${poId}`} name="date" type="date" defaultValue={today} max={today} required />
        </FormField>
      </div>
      <FormError state={state} />
      <DialogActions>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <SubmitButton>Record payment</SubmitButton>
      </DialogActions>
    </form>
  );
}

export function PayButton({
  poId,
  balance,
  today,
  label = "Record payment",
  variant = "primary",
  size = "md",
}: {
  poId: number;
  balance: number;
  today: string;
  label?: string;
  variant?: "primary" | "secondary" | "ghost";
  size?: "sm" | "md";
}) {
  const [open, setOpen] = useState(false);
  if (balance <= 0) return null;
  return (
    <>
      <Button variant={variant} size={size} onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Record supplier payment" description="Payment is applied to this purchase order.">
        <PayForm poId={poId} balance={balance} today={today} onClose={() => setOpen(false)} />
      </Modal>
    </>
  );
}
