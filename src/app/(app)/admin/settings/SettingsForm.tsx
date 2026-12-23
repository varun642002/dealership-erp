"use client";

import { useActionState } from "react";
import { Card, CardBody, FormField, Input, SubmitButton, Textarea } from "@/components/ui";
import type { ActionResult } from "@/lib/action";
import { saveSettings } from "./actions";

export function SettingsForm({ values }: { values: Record<string, string> }) {
  const [state, action] = useActionState<ActionResult<undefined> | null, FormData>(saveSettings, null);
  const fe = state?.fieldErrors;
  const v = (k: string) => values[k] ?? "";
  return (
    <Card className="max-w-2xl">
      <CardBody>
        <form action={action} className="grid gap-4 sm:grid-cols-2">
          <FormField label="Dealership name" htmlFor="dealer_name" error={fe?.dealer_name}>
            <Input id="dealer_name" name="dealer_name" defaultValue={v("dealer_name")} required />
          </FormField>
          <FormField label="State" htmlFor="dealer_state" error={fe?.dealer_state} hint="Sales to other states use IGST.">
            <Input id="dealer_state" name="dealer_state" defaultValue={v("dealer_state")} required />
          </FormField>
          <FormField label="GSTIN" htmlFor="dealer_gstin" error={fe?.dealer_gstin}>
            <Input id="dealer_gstin" name="dealer_gstin" defaultValue={v("dealer_gstin")} />
          </FormField>
          <FormField label="Phone" htmlFor="dealer_phone" error={fe?.dealer_phone}>
            <Input id="dealer_phone" name="dealer_phone" defaultValue={v("dealer_phone")} />
          </FormField>
          <FormField label="Email" htmlFor="dealer_email" error={fe?.dealer_email}>
            <Input id="dealer_email" name="dealer_email" defaultValue={v("dealer_email")} />
          </FormField>
          <div />
          <div className="sm:col-span-2">
            <FormField label="Address" htmlFor="dealer_address" error={fe?.dealer_address}>
              <Textarea id="dealer_address" name="dealer_address" defaultValue={v("dealer_address")} />
            </FormField>
          </div>
          <FormField label="Default warranty (months)" htmlFor="default_warranty_months" error={fe?.default_warranty_months}>
            <Input id="default_warranty_months" name="default_warranty_months" type="number" min={0} defaultValue={v("default_warranty_months")} />
          </FormField>
          <FormField label="Quotation validity (days)" htmlFor="quotation_validity_days" error={fe?.quotation_validity_days}>
            <Input id="quotation_validity_days" name="quotation_validity_days" type="number" min={1} defaultValue={v("quotation_validity_days")} />
          </FormField>
          <div className="flex items-center gap-3 sm:col-span-2">
            <SubmitButton>Save settings</SubmitButton>
            {state?.ok && <span role="status" className="text-sm text-brand-700">Saved.</span>}
            {state && !state.ok && state.error && <span role="alert" className="text-sm text-red-600">{state.error}</span>}
          </div>
        </form>
      </CardBody>
    </Card>
  );
}
