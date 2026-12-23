"use client";

import { useRouter } from "next/navigation";
import { Card, CardBody, ButtonLink, FormField, Input, Select } from "@/components/ui";
import { createCustomerAction, updateCustomerAction } from "@/app/(app)/customers/actions";
import { FARMER_TYPES, FARMER_TYPE_LABELS } from "@/lib/crm/constants";
import { ErrorBanner, PendingButton } from "./FormParts";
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
    <form onSubmit={onSubmit} className="space-y-6">
      {editing && <input type="hidden" name="id" value={initial?.id} />}
      <Card>
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <FormField label="Name *" htmlFor="c-name" error={fe.name}>
            <Input id="c-name" name="name" defaultValue={v.name ?? ""} required maxLength={100} invalid={!!fe.name} />
          </FormField>
          <FormField label="Phone *" htmlFor="c-phone" error={fe.phone}>
            <Input id="c-phone" name="phone" type="tel" defaultValue={v.phone ?? ""} required invalid={!!fe.phone} />
          </FormField>
          <FormField label="Email" htmlFor="c-email" error={fe.email}>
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
          <FormField label="Village / town" htmlFor="c-village" error={fe.village}>
            <Input id="c-village" name="village" defaultValue={v.village ?? ""} />
          </FormField>
          <FormField label="District" htmlFor="c-district" error={fe.district}>
            <Input id="c-district" name="district" defaultValue={v.district ?? ""} />
          </FormField>
          <FormField label="State" htmlFor="c-state" error={fe.state} hint="Used to decide CGST/SGST vs IGST on invoices.">
            <Input id="c-state" name="state" defaultValue={v.state ?? (editing ? "" : defaultState)} />
          </FormField>
          <FormField label="GSTIN" htmlFor="c-gstin" error={fe.gstin} hint="Only for business customers.">
            <Input id="c-gstin" name="gstin" defaultValue={v.gstin ?? ""} maxLength={15} className="uppercase" invalid={!!fe.gstin} />
          </FormField>
          <FormField label="Land holding (acres)" htmlFor="c-land" error={fe.land_acres}>
            <Input id="c-land" name="land_acres" type="number" step="0.01" min="0" defaultValue={v.land_acres ?? ""} invalid={!!fe.land_acres} />
          </FormField>
          <FormField label="Crops grown" htmlFor="c-crops" error={fe.crops}>
            <Input id="c-crops" name="crops" defaultValue={v.crops ?? ""} placeholder="e.g. Paddy, sugarcane" />
          </FormField>
          <div className="sm:col-span-2">
            <FormField label="Preferred machinery" htmlFor="c-pref" error={fe.preferred_machinery}>
              <Input id="c-pref" name="preferred_machinery" defaultValue={v.preferred_machinery ?? ""} placeholder="e.g. Tractor 45-50 HP" />
            </FormField>
          </div>
        </CardBody>
      </Card>

      {duplicate && (
        <label className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <input type="checkbox" name="allowDuplicate" className="mt-0.5" />
          <span>This is a different customer who shares the same phone number (for example a family member). Save anyway.</span>
        </label>
      )}
      <ErrorBanner message={formError(state)} />
      <div className="flex justify-end gap-2">
        <ButtonLink href={editing ? `/customers/${initial?.id}` : "/customers"} variant="secondary">Cancel</ButtonLink>
        <PendingButton pending={pending}>{editing ? "Save changes" : "Create customer"}</PendingButton>
      </div>
    </form>
  );
}
