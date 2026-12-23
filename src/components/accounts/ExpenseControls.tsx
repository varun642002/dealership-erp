"use client";

import { useActionState, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button, FormField, Input, Select, SlideOver, SubmitButton, Textarea } from "@/components/ui";
import { addExpense, removeExpense } from "@/app/(app)/accounts/actions";
import { DialogActions, FormError, useOnSuccess, type ActionState } from "@/components/procurement/shared";

function ExpenseForm({ categories, today, onClose }: { categories: string[]; today: string; onClose: () => void }) {
  const [state, action] = useActionState<ActionState, FormData>(addExpense, null);
  useOnSuccess(state, onClose);
  const fe = state?.fieldErrors;
  return (
    <form action={action} className="space-y-4">
      <FormField label="Amount" htmlFor="ex-amt" error={fe?.amount} required>
        <Input id="ex-amt" name="amount" type="number" min="0.01" step="0.01" prefix="₹" inputClassName="tnum" required invalid={!!fe?.amount} placeholder="0.00" />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Date" htmlFor="ex-date" error={fe?.date} required>
          <Input id="ex-date" name="date" type="date" defaultValue={today} max={today} required />
        </FormField>
        <FormField label="Category" htmlFor="ex-cat" error={fe?.category} required>
          <Select id="ex-cat" name="category" defaultValue={categories[0]}>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </FormField>
      </div>
      <FormField label="Paid by" htmlFor="ex-mode" error={fe?.mode}>
        <Select id="ex-mode" name="mode" defaultValue="cash">
          <option value="cash">Cash</option>
          <option value="upi">UPI</option>
          <option value="bank">Bank transfer</option>
          <option value="cheque">Cheque</option>
        </Select>
      </FormField>
      <FormField label="Note" htmlFor="ex-note" error={fe?.note} optional>
        <Textarea id="ex-note" name="note" rows={3} maxLength={300} placeholder="What was this for?" />
      </FormField>
      <FormError state={state} />
      <DialogActions>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <SubmitButton>Add expense</SubmitButton>
      </DialogActions>
    </form>
  );
}

export function AddExpenseButton({ categories, today }: { categories: string[]; today: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus size={16} /> Add expense
      </Button>
      <SlideOver open={open} onClose={() => setOpen(false)} title="Add expense" description="Record a running cost paid out of the dealership.">
        <ExpenseForm categories={categories} today={today} onClose={() => setOpen(false)} />
      </SlideOver>
    </>
  );
}

export function DeleteExpenseButton({ id, label }: { id: number; label: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(removeExpense, null);
  return (
    <form
      action={action}
      className="inline"
      onSubmit={(e) => {
        if (!window.confirm(`Delete this expense (${label})?`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="ghost" size="sm" iconOnly aria-label={`Delete expense ${label}`} title="Delete" disabled={pending} className="text-muted hover:text-danger-ink">
        <Trash2 size={15} />
      </Button>
      {state && !state.ok && state.error && (
        <span role="alert" className="ml-2 text-small text-danger-ink">
          {state.error}
        </span>
      )}
    </form>
  );
}
