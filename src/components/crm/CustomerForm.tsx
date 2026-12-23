"use client";

import { useRouter } from "next/navigation";
import { Alert, ButtonLink, Card, FormField, Input, Select } from "@/components/ui";
import { createCustomerAction, updateCustomerAction } from "@/app/(app)/customers/actions";
import { FARMER_TYPES, FARMER_TYPE_LABELS } from "@/lib/crm/constants";
import { ErrorBanner, PendingButton, StickyActions } from "./FormParts";
import { formError, useCrmForm } from "./useCrmForm";

export type CustomerFormValues = {
  id?: number;
  name?: string;
  phone?: string;
  village?: string | null;
  district?: string | null;
  state?: string | null;
  gstin?: string | null;
  land_acres?: number | null;
  crops?: string | null;
  email?: string | null;
  farmer_type?: string | null;
  preferred_machinery?: string | null;
};

export function CustomerForm({ initial, defaultState }: { initial?: CustomerFormValues; defaultState: string }) {
  const router = useRouter();
  const editing = initial?.id !== undefined;
  const { state, pending, onSubmit } = useCrmForm<{ id: number }>(editing ? updateCustomerAction : createCustomerAction, {
    refresh: false,
    onSuccess: (data) => {
      const id = data?.id ?? initial?.id;
      router.push(id ? `/customers/${id}` : "/customers");
      router.refresh();
    },
  });
  const fe = state?.fieldErrors ?? {};
  const duplicate = Boolean(fe.phone && fe.phone.includes("already uses"));
  const v = initial ?? {};

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {editing && <input type="hidden" name="id" value={initial?.id} />}
      <Card title="Contact" description="How to reach the customer. The phone number is checked for duplicates.">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Name" htmlFor="c-name" error={fe.name} required>
            <Input id="c-name" name="name" defaultValue={v.name ?? ""} required maxLength={100} invalid={!!fe.name} autoComplete="off" />
          </FormField>
          <FormField label="Phone" htmlFor="c-phone" error={fe.phone} required>
            <Input id="c-phone" name="phone" type="tel" defaultValue={v.phone ?? ""} required invalid={!!fe.phone} />
          </FormField>
          <FormField label="Email" htmlFor="c-email" error={fe.email} optional>
            <Input id="c-email" name="email" type="email" defaultValue={v.email ?? ""} invalid={!!fe.email} />
          </FormField>
          <FormField label="Farmer / business type" htmlFor="c-type" error={fe.farmer_type}>
            <Select id="c-type" name="farmer_type" defaultValue={v.farmer_type ?? ""}>
              <option value="">Not specified</option>
              {FARMER_TYPES.map((t) => (
                <option key={t} value={t}>{FARMER_TYPE_LABELS[t]}</option>
              ))}
            </Select>
          </FormField>
        </div>
        {duplicate && (
          <Alert tone="warning" className="mt-4">
            <label className="flex items-start gap-2">
              <input type="checkbox" name="allowDuplicate" className="mt-1" />
              <span>This is a different customer who shares the same phone number (for example a family member). Save anyway.</span>
            </label>
          </Alert>
        )}
      </Card>

      <Card title="Address" description="State decides CGST/SGST or IGST on invoices.">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Village / town" htmlFor="c-village" error={fe.village}>
            <Input id="c-village" name="village" defaultValue={v.village ?? ""} />
          </FormField>
          <FormField label="District" htmlFor="c-district" error={fe.district}>
            <Input id="c-district" name="district" defaultValue={v.district ?? ""} />
          </FormField>
          <FormField label="State" htmlFor="c-state" error={fe.state}>
            <Input id="c-state" name="state" defaultValue={v.state ?? (editing ? "" : defaultState)} />
          </FormField>
          <FormField label="GSTIN" htmlFor="c-gstin" error={fe.gstin} hint="Only for business customers." optional>
            <Input id="c-gstin" name="gstin" defaultValue={v.gstin ?? ""} maxLength={15} className="uppercase" invalid={!!fe.gstin} />
          </FormField>
        </div>
      </Card>

      <Card title="Farm and interests" description="Helps the sales team recommend the right machinery.">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Land holding" htmlFor="c-land" error={fe.land_acres} optional>
            <Input id="c-land" name="land_acres" type="number" step="0.01" min="0" defaultValue={v.land_acres ?? ""} invalid={!!fe.land_acres} suffix="acres" />
          </FormField>
          <FormField label="Crops grown" htmlFor="c-crops" error={fe.crops} optional>
            <Input id="c-crops" name="crops" defaultValue={v.crops ?? ""} placeholder="e.g. Paddy, sugarcane" />
          </FormField>
          <div className="sm:col-span-2">
            <FormField label="Preferred machinery" htmlFor="c-pref" error={fe.preferred_machinery} optional>
              <Input id="c-pref" name="preferred_machinery" defaultValue={v.preferred_machinery ?? ""} placeholder="e.g. Tractor 45-50 HP" />
            </FormField>
          </div>
        </div>
      </Card>

      <ErrorBanner message={formError(state)} />
      <StickyActions>
        <ButtonLink href={editing ? `/customers/${initial?.id}` : "/customers"} variant="ghost">Cancel</ButtonLink>
        <PendingButton pending={pending}>{editing ? "Save changes" : "Create customer"}</PendingButton>
      </StickyActions>
    </form>
  );
}
