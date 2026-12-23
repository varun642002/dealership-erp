"use client";

import { useActionState } from "react";
import { useRouter } from "next/navigation";
import { ButtonLink, Card, FormField, Input, SubmitButton } from "@/components/ui";
import { createSupplier, updateSupplier } from "@/app/(app)/procurement/actions";
import { FormActionBar } from "./FormActionBar";
import { FormError, INDIAN_STATES, useOnSuccess, type ActionState } from "./shared";

export type SupplierFormData = { id: number; name: string; gstin: string | null; phone: string | null; state: string | null };

export function SupplierForm({ supplier }: { supplier?: SupplierFormData }) {
  const router = useRouter();
  const [state, action] = useActionState<ActionState, FormData>(supplier ? updateSupplier : createSupplier, null);
  useOnSuccess(state, () => {
    const id = (state?.data as { id: number } | undefined)?.id ?? supplier?.id;
    router.push(id ? `/procurement/suppliers/${id}` : "/procurement/suppliers");
  });
  const fe = state?.fieldErrors;
  return (
    <form action={action}>
      {supplier && <input type="hidden" name="id" value={supplier.id} />}
      <div className="max-w-3xl space-y-5">
        <FormError state={state} />
        <Card title="Business details" description="How this supplier appears on purchase orders.">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Supplier name" htmlFor="s-name" error={fe?.name} required className="sm:col-span-2">
              <Input id="s-name" name="name" defaultValue={supplier?.name ?? ""} required maxLength={120} invalid={!!fe?.name} placeholder="Registered or trading name" />
            </FormField>
            <FormField label="GSTIN" htmlFor="s-gstin" error={fe?.gstin} hint="15 characters" optional>
              <Input id="s-gstin" name="gstin" defaultValue={supplier?.gstin ?? ""} maxLength={15} className="uppercase" invalid={!!fe?.gstin} />
            </FormField>
            <FormField label="Phone" htmlFor="s-phone" error={fe?.phone} optional>
              <Input id="s-phone" name="phone" type="tel" defaultValue={supplier?.phone ?? ""} invalid={!!fe?.phone} />
            </FormField>
          </div>
        </Card>
        <Card title="Tax location" description="Decides CGST and SGST versus IGST on purchases.">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="State" htmlFor="s-state" error={fe?.state} optional>
              <Input id="s-state" name="state" list="s-states" defaultValue={supplier?.state ?? ""} placeholder="Start typing a state" />
              <datalist id="s-states">
                {INDIAN_STATES.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </FormField>
          </div>
        </Card>
      </div>
      <FormActionBar>
        <ButtonLink href={supplier ? `/procurement/suppliers/${supplier.id}` : "/procurement/suppliers"} variant="secondary">
          Cancel
        </ButtonLink>
        <SubmitButton>{supplier ? "Save changes" : "Add supplier"}</SubmitButton>
      </FormActionBar>
    </form>
  );
}
