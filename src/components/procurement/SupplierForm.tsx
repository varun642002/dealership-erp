"use client";

import { useActionState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardBody, ButtonLink, FormField, Input, SubmitButton } from "@/components/ui";
import { createSupplier, updateSupplier } from "@/app/(app)/procurement/actions";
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
    <Card className="max-w-2xl">
      <CardBody>
        <form action={action} className="space-y-4">
          {supplier && <input type="hidden" name="id" value={supplier.id} />}
          <FormField label="Supplier name" htmlFor="s-name" error={fe?.name}>
            <Input id="s-name" name="name" defaultValue={supplier?.name ?? ""} required maxLength={120} invalid={!!fe?.name} />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="GSTIN" htmlFor="s-gstin" error={fe?.gstin} hint="Optional, 15 characters">
              <Input id="s-gstin" name="gstin" defaultValue={supplier?.gstin ?? ""} maxLength={15} className="uppercase" invalid={!!fe?.gstin} />
            </FormField>
            <FormField label="Phone" htmlFor="s-phone" error={fe?.phone}>
              <Input id="s-phone" name="phone" type="tel" defaultValue={supplier?.phone ?? ""} invalid={!!fe?.phone} />
            </FormField>
          </div>
          <FormField label="State" htmlFor="s-state" error={fe?.state} hint="Used to decide CGST/SGST vs IGST on purchases">
            <Input id="s-state" name="state" list="s-states" defaultValue={supplier?.state ?? ""} />
            <datalist id="s-states">
              {INDIAN_STATES.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </FormField>
          <FormError state={state} />
          <div className="flex justify-end gap-2">
            <ButtonLink href={supplier ? `/procurement/suppliers/${supplier.id}` : "/procurement/suppliers"} variant="secondary">
              Cancel
            </ButtonLink>
            <SubmitButton>{supplier ? "Save changes" : "Add supplier"}</SubmitButton>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}
