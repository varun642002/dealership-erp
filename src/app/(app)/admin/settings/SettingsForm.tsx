"use client";

import { useActionState } from "react";
import { Alert, ButtonLink, Card, FormField, Input, SubmitButton, Textarea } from "@/components/ui";
import { FormActionBar } from "@/components/procurement/FormActionBar";
import type { ActionResult } from "@/lib/action";
import { saveSettings } from "./actions";

export function SettingsForm({ values }: { values: Record<string, string> }) {
  const [state, action] = useActionState<ActionResult<undefined> | null, FormData>(saveSettings, null);
  const fe = state?.fieldErrors;
  const v = (k: string) => values[k] ?? "";
  return (
    <form action={action}>
      <div className="max-w-3xl space-y-5">
        {state?.ok && <Alert tone="success">Settings saved.</Alert>}
        {state && !state.ok && state.error && <Alert tone="danger">{state.error}</Alert>}

        <Card title="Dealership" description="Printed at the top of quotations, invoices and delivery challans.">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Dealership name" htmlFor="dealer_name" error={fe?.dealer_name} required className="sm:col-span-2">
              <Input id="dealer_name" name="dealer_name" defaultValue={v("dealer_name")} required invalid={!!fe?.dealer_name} />
            </FormField>
            <FormField label="GSTIN" htmlFor="dealer_gstin" error={fe?.dealer_gstin}>
              <Input id="dealer_gstin" name="dealer_gstin" defaultValue={v("dealer_gstin")} className="uppercase" invalid={!!fe?.dealer_gstin} />
            </FormField>
            <FormField label="State" htmlFor="dealer_state" error={fe?.dealer_state} hint="Sales to other states use IGST." required>
              <Input id="dealer_state" name="dealer_state" defaultValue={v("dealer_state")} required invalid={!!fe?.dealer_state} />
            </FormField>
          </div>
        </Card>

        <Card title="Contact" description="How customers reach you.">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Phone" htmlFor="dealer_phone" error={fe?.dealer_phone}>
              <Input id="dealer_phone" name="dealer_phone" defaultValue={v("dealer_phone")} invalid={!!fe?.dealer_phone} />
            </FormField>
            <FormField label="Email" htmlFor="dealer_email" error={fe?.dealer_email}>
              <Input id="dealer_email" name="dealer_email" defaultValue={v("dealer_email")} invalid={!!fe?.dealer_email} />
            </FormField>
            <FormField label="Address" htmlFor="dealer_address" error={fe?.dealer_address} className="sm:col-span-2">
              <Textarea id="dealer_address" name="dealer_address" defaultValue={v("dealer_address")} invalid={!!fe?.dealer_address} />
            </FormField>
          </div>
        </Card>

        <Card title="Defaults" description="Starting values for new quotations and warranties.">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Default warranty" htmlFor="default_warranty_months" error={fe?.default_warranty_months}>
              <Input
                id="default_warranty_months"
                name="default_warranty_months"
                type="number"
                min={0}
                suffix="months"
                inputClassName="tnum"
                defaultValue={v("default_warranty_months")}
                invalid={!!fe?.default_warranty_months}
              />
            </FormField>
            <FormField label="Quotation validity" htmlFor="quotation_validity_days" error={fe?.quotation_validity_days}>
              <Input
                id="quotation_validity_days"
                name="quotation_validity_days"
                type="number"
                min={1}
                suffix="days"
                inputClassName="tnum"
                defaultValue={v("quotation_validity_days")}
                invalid={!!fe?.quotation_validity_days}
              />
            </FormField>
          </div>
        </Card>
      </div>
      <FormActionBar>
        <ButtonLink href="/dashboard" variant="ghost">
          Cancel
        </ButtonLink>
        <SubmitButton>Save settings</SubmitButton>
      </FormActionBar>
    </form>
  );
}
