"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { IndianRupee } from "lucide-react";
import { Alert, Button, FormField, Input, Select, SlideOver, SubmitButton } from "@/components/ui";
import type { ActionResult } from "@/lib/action";
import { formatINR } from "@/lib/money";
import { PAYMENT_MODES } from "@/lib/sales/calc";
import { recordPayment } from "@/app/(app)/sales/actions";

type State = ActionResult<unknown> | null;

export type PayableInvoice = { id: number; no: string; customer_name: string; balance: number };

const MODE_LABEL: Record<string, string> = { cash: "Cash", upi: "UPI", bank: "Bank transfer", cheque: "Cheque", finance: "Finance disbursement" };

function PaymentFormBody({ invoices, today, onClose }: { invoices: PayableInvoice[]; today: string; onClose: () => void }) {
  const router = useRouter();
  const [state, action] = useActionState<State, FormData>(recordPayment, null);
  const [invoiceId, setInvoiceId] = useState(invoices[0]?.id ?? 0);
  const selected = invoices.find((i) => i.id === invoiceId);
  const [amount, setAmount] = useState(selected ? String(selected.balance / 100) : "");
  const fe = state?.fieldErrors;

  useEffect(() => {
    if (!state?.ok) return;
    onClose();
    router.refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  return (
    <form action={action} className="space-y-5">
      {invoices.length === 1 ? (
        <>
          <input type="hidden" name="invoiceId" value={invoices[0].id} />
          <div className="rounded-xl border border-line bg-surface-2 p-4">
            <p className="text-body font-medium text-ink">{invoices[0].no}</p>
            <p className="text-small text-muted">{invoices[0].customer_name}</p>
            <p className="mt-3 text-label text-muted">Balance due</p>
            <p className="text-kpi tabular-nums text-ink">{formatINR(invoices[0].balance)}</p>
          </div>
        </>
      ) : (
        <FormField label="Invoice" htmlFor="p-inv" error={fe?.invoiceId}>
          <Select
            id="p-inv"
            name="invoiceId"
            value={invoiceId}
            onChange={(e) => {
              const id = Number(e.target.value);
              setInvoiceId(id);
              const inv = invoices.find((i) => i.id === id);
              if (inv) setAmount(String(inv.balance / 100));
            }}
          >
            {invoices.map((i) => (
              <option key={i.id} value={i.id}>
                {i.no} - {i.customer_name} (due {formatINR(i.balance)})
              </option>
            ))}
          </Select>
        </FormField>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Amount" htmlFor="p-amt" error={fe?.amount} hint={selected ? `Balance due ${formatINR(selected.balance)}` : undefined} required>
          <Input
            id="p-amt"
            name="amount"
            inputMode="decimal"
            required
            prefix="₹"
            value={amount}
            invalid={Boolean(fe?.amount)}
            onChange={(e) => setAmount(e.target.value)}
          />
        </FormField>
        <FormField label="Payment date" htmlFor="p-date" error={fe?.date} required>
          <Input id="p-date" name="date" type="date" required defaultValue={today} invalid={Boolean(fe?.date)} />
        </FormField>
        <FormField label="Mode" htmlFor="p-mode" error={fe?.mode}>
          <Select id="p-mode" name="mode" defaultValue="cash">
            {PAYMENT_MODES.map((m) => (
              <option key={m} value={m}>
                {MODE_LABEL[m]}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label="Reference no." htmlFor="p-ref" error={fe?.refNo} hint="UPI, cheque or UTR number" optional>
          <Input id="p-ref" name="refNo" maxLength={60} invalid={Boolean(fe?.refNo)} />
        </FormField>
      </div>
      {state && !state.ok && state.error && <Alert tone="danger">{state.error}</Alert>}
      <div className="flex justify-end gap-2 border-t border-line-soft pt-4">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <SubmitButton>Record payment</SubmitButton>
      </div>
    </form>
  );
}

/** Button + slide-over. Pass one invoice for the invoice page, or many to let the user pick (payments page). */
export function RecordPaymentButton({
  invoices,
  today,
  label = "Record payment",
  variant = "primary",
}: {
  invoices: PayableInvoice[];
  today: string;
  label?: string;
  variant?: "primary" | "secondary";
}) {
  const [open, setOpen] = useState(false);
  if (invoices.length === 0) return null;
  return (
    <>
      <Button variant={variant} onClick={() => setOpen(true)}>
        <IndianRupee size={16} />
        {label}
      </Button>
      <SlideOver
        open={open}
        onClose={() => setOpen(false)}
        title="Record payment"
        description={invoices.length === 1 ? "Add a receipt against this invoice." : "Pick an invoice and add a receipt."}
      >
        {open && <PaymentFormBody invoices={invoices} today={today} onClose={() => setOpen(false)} />}
      </SlideOver>
    </>
  );
}
