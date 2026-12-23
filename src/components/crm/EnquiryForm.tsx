"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ButtonLink, Card, CardBody, FormField, Input, Select, Textarea } from "@/components/ui";
import { createEnquiryAction, updateEnquiryAction } from "@/app/(app)/enquiries/actions";
import { ENQUIRY_SOURCES, ENQUIRY_SOURCE_LABELS } from "@/lib/crm/constants";
import { ErrorBanner, PendingButton } from "./FormParts";
import { formError, useCrmForm } from "./useCrmForm";

type Opt = { id: number; label: string };

export type EnquiryFormInitial = {
  id: number;
  customerLabel: string;
  product_id: number | null;
  source: string | null;
  budgetRupees: number | null;
  assigned_to: number | null;
};

export function EnquiryForm({
  customers,
  products,
  users,
  presetCustomerId,
  canCreateCustomer,
  defaultAssignee,
  initial,
}: {
  customers: Opt[];
  products: Opt[];
  users: Opt[];
  presetCustomerId?: number | null;
  canCreateCustomer: boolean;
  defaultAssignee: number | null;
  initial?: EnquiryFormInitial;
}) {
  const router = useRouter();
  const editing = Boolean(initial);
  const [mode, setMode] = useState<"existing" | "new">("existing");
  const { state, pending, onSubmit } = useCrmForm<{ id: number }>(editing ? updateEnquiryAction : createEnquiryAction, {
    refresh: false,
    onSuccess: (data) => {
      router.push(`/enquiries/${data?.id ?? initial?.id}`);
      router.refresh();
    },
  });
  const fe = state?.fieldErrors ?? {};
  const phoneError = fe.new_phone ?? fe.phone;
  const duplicate = Boolean(phoneError && phoneError.includes("already uses"));

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <Card>
        <CardBody className="space-y-4">
          <h2 className="text-sm font-semibold text-stone-800">Customer</h2>
          {editing ? (
            <p className="text-sm text-stone-700">{initial?.customerLabel}</p>
          ) : (
            <>
              {canCreateCustomer && (
                <div className="flex gap-4 text-sm">
                  <label className="flex items-center gap-2">
                    <input type="radio" name="_mode" checked={mode === "existing"} onChange={() => setMode("existing")} /> Existing customer
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="radio" name="_mode" checked={mode === "new"} onChange={() => setMode("new")} /> New customer
                  </label>
                </div>
              )}
              {mode === "existing" ? (
                <FormField label="Customer *" htmlFor="e-customer" error={fe.customer_id}>
                  <Select id="e-customer" name="customer_id" defaultValue={presetCustomerId ? String(presetCustomerId) : ""} required invalid={!!fe.customer_id}>
                    <option value="">Select a customer...</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>{c.label}</option>
                    ))}
                  </Select>
                </FormField>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField label="Name *" htmlFor="e-new-name" error={fe.new_name}>
                    <Input id="e-new-name" name="new_name" required maxLength={100} invalid={!!fe.new_name} />
                  </FormField>
                  <FormField label="Phone *" htmlFor="e-new-phone" error={phoneError}>
                    <Input id="e-new-phone" name="new_phone" type="tel" required invalid={!!phoneError} />
                  </FormField>
                  <FormField label="Village / town" htmlFor="e-new-village">
                    <Input id="e-new-village" name="new_village" />
                  </FormField>
                  <FormField label="District" htmlFor="e-new-district">
                    <Input id="e-new-district" name="new_district" />
                  </FormField>
                  {duplicate && (
                    <label className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 sm:col-span-2">
                      <input type="checkbox" name="allowDuplicate" className="mt-0.5" />
                      <span>This is a different person who shares the same phone number. Create anyway.</span>
                    </label>
                  )}
                </div>
              )}
            </>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <h2 className="text-sm font-semibold text-stone-800 sm:col-span-2">Enquiry details</h2>
          <FormField label="Product of interest" htmlFor="e-product" error={fe.product_id}>
            <Select id="e-product" name="product_id" defaultValue={initial?.product_id ? String(initial.product_id) : ""}>
              <option value="">Not decided</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </Select>
          </FormField>
          <FormField label="Source" htmlFor="e-source" error={fe.source}>
            <Select id="e-source" name="source" defaultValue={initial?.source ?? ""}>
              <option value="">Not recorded</option>
              {ENQUIRY_SOURCES.map((s) => (
                <option key={s} value={s}>{ENQUIRY_SOURCE_LABELS[s]}</option>
              ))}
            </Select>
          </FormField>
          <FormField label="Budget (Rs.)" htmlFor="e-budget" error={fe.budget}>
            <Input id="e-budget" name="budget" type="number" min="0" step="0.01" defaultValue={initial?.budgetRupees ?? ""} placeholder="e.g. 750000" invalid={!!fe.budget} />
          </FormField>
          <FormField label="Assigned to" htmlFor="e-assigned" error={fe.assigned_to}>
            <Select id="e-assigned" name="assigned_to" defaultValue={String(initial ? (initial.assigned_to ?? "") : (defaultAssignee ?? ""))}>
              <option value="">Unassigned</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>{u.label}</option>
              ))}
            </Select>
          </FormField>
          {!editing && (
            <div className="sm:col-span-2">
              <FormField label="Notes" htmlFor="e-notes" error={fe.notes}>
                <Textarea id="e-notes" name="notes" placeholder="What does the customer need? Finance, exchange, delivery timing..." />
              </FormField>
            </div>
          )}
        </CardBody>
      </Card>

      <ErrorBanner message={formError(state)} />
      <div className="flex justify-end gap-2">
        <ButtonLink href={initial ? `/enquiries/${initial.id}` : "/enquiries"} variant="secondary">Cancel</ButtonLink>
        <PendingButton pending={pending}>{editing ? "Save changes" : "Create enquiry"}</PendingButton>
      </div>
    </form>
  );
}
