"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Avatar, ButtonLink, Card, FormField, Input, Select, Textarea } from "@/components/ui";
import { createEnquiryAction, updateEnquiryAction } from "@/app/(app)/enquiries/actions";
import { ENQUIRY_SOURCES, ENQUIRY_SOURCE_LABELS } from "@/lib/crm/constants";
import { ErrorBanner, PendingButton, StickyActions } from "./FormParts";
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
    <form onSubmit={onSubmit} className="space-y-5">
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <Card title="Customer" description={editing ? "The customer cannot be changed on an existing enquiry." : "Who is asking about a machine."}>
        {editing ? (
          <p className="flex items-center gap-3 text-body text-ink">
            <Avatar name={initial?.customerLabel ?? "?"} />
            {initial?.customerLabel}
          </p>
        ) : (
          <div className="space-y-4">
            {canCreateCustomer && (
              <div className="inline-flex rounded-lg border border-line-strong bg-surface-2 p-0.5 text-body" role="radiogroup" aria-label="Customer type">
                <label className={`cursor-pointer rounded-md px-3 py-1.5 font-medium focus-within:ring-[3px] focus-within:ring-brand-500/35 ${mode === "existing" ? "bg-surface text-brand-700 shadow-xs" : "text-muted"}`}>
                  <input type="radio" name="_mode" className="sr-only" checked={mode === "existing"} onChange={() => setMode("existing")} /> Existing customer
                </label>
                <label className={`cursor-pointer rounded-md px-3 py-1.5 font-medium focus-within:ring-[3px] focus-within:ring-brand-500/35 ${mode === "new" ? "bg-surface text-brand-700 shadow-xs" : "text-muted"}`}>
                  <input type="radio" name="_mode" className="sr-only" checked={mode === "new"} onChange={() => setMode("new")} /> New customer
                </label>
              </div>
            )}
            {mode === "existing" ? (
              <FormField label="Customer" htmlFor="e-customer" error={fe.customer_id} required>
                <Select id="e-customer" name="customer_id" defaultValue={presetCustomerId ? String(presetCustomerId) : ""} required invalid={!!fe.customer_id}>
                  <option value="">Select a customer...</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </Select>
              </FormField>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Name" htmlFor="e-new-name" error={fe.new_name} required>
                  <Input id="e-new-name" name="new_name" required maxLength={100} invalid={!!fe.new_name} />
                </FormField>
                <FormField label="Phone" htmlFor="e-new-phone" error={phoneError} required>
                  <Input id="e-new-phone" name="new_phone" type="tel" required invalid={!!phoneError} />
                </FormField>
                <FormField label="Village / town" htmlFor="e-new-village" optional>
                  <Input id="e-new-village" name="new_village" />
                </FormField>
                <FormField label="District" htmlFor="e-new-district" optional>
                  <Input id="e-new-district" name="new_district" />
                </FormField>
                {duplicate && (
                  <Alert tone="warning" className="sm:col-span-2">
                    <label className="flex items-start gap-2">
                      <input type="checkbox" name="allowDuplicate" className="mt-1" />
                      <span>This is a different person who shares the same phone number. Create anyway.</span>
                    </label>
                  </Alert>
                )}
              </div>
            )}
          </div>
        )}
      </Card>

      <Card title="Enquiry details" description="What they want, the budget and who follows up.">
        <div className="grid gap-4 sm:grid-cols-2">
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
          <FormField label="Budget" htmlFor="e-budget" error={fe.budget} optional>
            <Input id="e-budget" name="budget" type="number" inputMode="decimal" min="0" step="0.01" defaultValue={initial?.budgetRupees ?? ""} placeholder="e.g. 750000" invalid={!!fe.budget} prefix="₹" />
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
              <FormField label="Notes" htmlFor="e-notes" error={fe.notes} optional>
                <Textarea id="e-notes" name="notes" placeholder="What does the customer need? Finance, exchange, delivery timing..." />
              </FormField>
            </div>
          )}
        </div>
      </Card>

      <ErrorBanner message={formError(state)} />
      <StickyActions>
        <ButtonLink href={initial ? `/enquiries/${initial.id}` : "/enquiries"} variant="ghost">Cancel</ButtonLink>
        <PendingButton pending={pending}>{editing ? "Save changes" : "Create enquiry"}</PendingButton>
      </StickyActions>
    </form>
  );
}
