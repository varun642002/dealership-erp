"use client";

import { useActionState, useState } from "react";
import { Button, FormField, Input, Modal, Select, SubmitButton } from "@/components/ui";
import { recordPayment } from "@/app/(app)/procurement/actions";
import { formatINR } from "@/lib/money";
import { FormError, useOnSuccess, type ActionState } from "./shared";

function PayForm({ poId, balance, today, onClose }: { poId: number; balance: number; today: string; onClose: () => void }) {
  const [state, action] = useActionState<ActionState, FormData>(recordPayment, null);
  useOnSuccess(state, onClose);
  const fe = state?.fieldErrors;
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="poId" value={poId} />
      <p className="text-sm text-stone-600">
        Outstanding on this order: <strong>{formatINR(balance)}</strong>
      </p>
      <FormField label="Amount (Rs.)" htmlFor={`pay-amt-${poId}`} error={fe?.amount}>
        <Input id={`pay-amt-${poId}`} name="amount" type="number" min="0.01" step="0.01" defaultValue={(balance / 100).toFixed(2)} required invalid={!!fe?.amount} />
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
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <SubmitButton>Record payment</SubmitButton>
      </div>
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
      <Modal open={open} onClose={() => setOpen(false)} title="Record supplier payment">
        <PayForm poId={poId} balance={balance} today={today} onClose={() => setOpen(false)} />
      </Modal>
    </>
  );
}
