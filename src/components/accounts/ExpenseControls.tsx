"use client";

import { useActionState, useState } from "react";
import { Plus } from "lucide-react";
import { Button, FormField, Input, Modal, Select, SubmitButton, Textarea } from "@/components/ui";
import { addExpense, removeExpense } from "@/app/(app)/accounts/actions";
import { FormError, useOnSuccess, type ActionState } from "@/components/procurement/shared";

function ExpenseForm({ categories, today, onClose }: { categories: string[]; today: string; onClose: () => void }) {
  const [state, action] = useActionState<ActionState, FormData>(addExpense, null);
  useOnSuccess(state, onClose);
  const fe = state?.fieldErrors;
  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Date" htmlFor="ex-date" error={fe?.date}>
          <Input id="ex-date" name="date" type="date" defaultValue={today} max={today} required />
        </FormField>
        <FormField label="Category" htmlFor="ex-cat" error={fe?.category}>
          <Select id="ex-cat" name="category" defaultValue={categories[0]}>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </FormField>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Amount (Rs.)" htmlFor="ex-amt" error={fe?.amount}>
          <Input id="ex-amt" name="amount" type="number" min="0.01" step="0.01" required invalid={!!fe?.amount} />
        </FormField>
        <FormField label="Paid by" htmlFor="ex-mode" error={fe?.mode}>
          <Select id="ex-mode" name="mode" defaultValue="cash">
            <option value="cash">Cash</option>
            <option value="upi">UPI</option>
            <option value="bank">Bank transfer</option>
            <option value="cheque">Cheque</option>
          </Select>
        </FormField>
      </div>
      <FormField label="Note" htmlFor="ex-note" error={fe?.note}>
        <Textarea id="ex-note" name="note" rows={2} maxLength={300} placeholder="What was this for?" />
      </FormField>
      <FormError state={state} />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <SubmitButton>Add expense</SubmitButton>
      </div>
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
      <Modal open={open} onClose={() => setOpen(false)} title="Add expense">
        <ExpenseForm categories={categories} today={today} onClose={() => setOpen(false)} />
      </Modal>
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
      <Button type="submit" variant="ghost" size="sm" disabled={pending}>
        Delete
      </Button>
      {state && !state.ok && state.error && (
        <span role="alert" className="ml-2 text-xs text-red-600">
          {state.error}
        </span>
      )}
    </form>
  );
}
