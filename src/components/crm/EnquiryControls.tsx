"use client";

import { useRef } from "react";
import { Check } from "lucide-react";
import { Button, FormField, Input, Textarea } from "@/components/ui";
import { addEnquiryNoteAction, changeEnquiryStatusAction } from "@/app/(app)/enquiries/actions";
import { addFollowupAction, deleteFollowupAction, setFollowupDoneAction } from "@/app/(app)/followups/actions";
import { ENQUIRY_STATUSES, ENQUIRY_STATUS_LABELS, type EnquiryStatus } from "@/lib/crm/constants";
import { cn } from "@/lib/cn";
import { ErrorBanner, PendingButton } from "./FormParts";
import { formError, useCrmForm } from "./useCrmForm";

export function StatusControl({ enquiryId, status }: { enquiryId: number; status: EnquiryStatus }) {
  const { state, pending, onSubmit } = useCrmForm(changeEnquiryStatusAction);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {ENQUIRY_STATUSES.map((s) => (
          <form key={s} onSubmit={onSubmit}>
            <input type="hidden" name="id" value={enquiryId} />
            <input type="hidden" name="status" value={s} />
            <button
              type="submit"
              disabled={pending || s === status}
              aria-pressed={s === status}
              className={cn(
                "inline-flex h-8 items-center rounded-full border px-3 text-[13px] font-medium transition-colors disabled:cursor-default",
                s === status
                  ? "border-brand-600 bg-brand-600 text-white"
                  : "border-line-strong bg-surface text-stone-700 hover:border-stone-400 hover:bg-stone-50 disabled:opacity-60",
              )}
            >
              {ENQUIRY_STATUS_LABELS[s]}
            </button>
          </form>
        ))}
      </div>
      <ErrorBanner message={formError(state)} />
    </div>
  );
}

export function NoteForm({ enquiryId }: { enquiryId: number }) {
  const ref = useRef<HTMLFormElement>(null);
  const { state, pending, onSubmit } = useCrmForm(addEnquiryNoteAction, { onSuccess: () => ref.current?.reset() });
  return (
    <form ref={ref} onSubmit={onSubmit} className="space-y-2">
      <input type="hidden" name="id" value={enquiryId} />
      <FormField label="Add a note" htmlFor="note" error={state?.fieldErrors?.note}>
        <Textarea id="note" name="note" rows={2} required maxLength={1000} placeholder="Call summary, customer requirement, price discussed..." />
      </FormField>
      <ErrorBanner message={formError(state)} />
      <div className="flex justify-end">
        <PendingButton pending={pending} variant="secondary" size="sm">Add note</PendingButton>
      </div>
    </form>
  );
}

export function AddFollowupForm({ enquiryId, today }: { enquiryId: number; today: string }) {
  const ref = useRef<HTMLFormElement>(null);
  const { state, pending, onSubmit } = useCrmForm(addFollowupAction, { onSuccess: () => ref.current?.reset() });
  const fe = state?.fieldErrors ?? {};
  return (
    <form ref={ref} onSubmit={onSubmit} className="space-y-3">
      <input type="hidden" name="enquiry_id" value={enquiryId} />
      <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
        <FormField label="Due date" htmlFor="fu-date" error={fe.due_date}>
          <Input id="fu-date" name="due_date" type="date" defaultValue={today} required invalid={!!fe.due_date} />
        </FormField>
        <FormField label="What to do" htmlFor="fu-note" error={fe.note}>
          <Input id="fu-note" name="note" maxLength={300} placeholder="e.g. Call about finance options" />
        </FormField>
      </div>
      <ErrorBanner message={formError(state)} />
      <div className="flex justify-end">
        <PendingButton pending={pending} size="sm">Add follow-up</PendingButton>
      </div>
    </form>
  );
}

/** Mark done / reopen (and optionally delete) one follow-up. `check` renders a round done toggle for agenda rows. */
export function FollowupButtons({
  id,
  done,
  allowDelete = false,
  variant = "buttons",
}: {
  id: number;
  done: boolean;
  allowDelete?: boolean;
  variant?: "buttons" | "check";
}) {
  const toggle = useCrmForm(setFollowupDoneAction);
  const del = useCrmForm(deleteFollowupAction);
  const err = formError(toggle.state) ?? formError(del.state);
  return (
    <div className={cn("flex flex-wrap items-center gap-2", variant === "buttons" && "justify-end")}>
      <form onSubmit={toggle.onSubmit}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="done" value={done ? "" : "true"} />
        {variant === "check" ? (
          <button
            type="submit"
            disabled={toggle.pending}
            aria-label={done ? "Reopen follow-up" : "Mark follow-up done"}
            title={done ? "Reopen" : "Mark done"}
            className={cn(
              "flex size-7 items-center justify-center rounded-full border-2 transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand-500/35 disabled:opacity-55",
              done ? "border-brand-600 bg-brand-600 text-white hover:bg-brand-700" : "border-stone-300 text-transparent hover:border-brand-600 hover:text-brand-600",
            )}
          >
            <Check size={15} strokeWidth={3} />
          </button>
        ) : (
          <Button type="submit" size="sm" variant={done ? "ghost" : "secondary"} loading={toggle.pending}>
            {done ? "Reopen" : "Mark done"}
          </Button>
        )}
      </form>
      {allowDelete && (
        <form
          onSubmit={(e) => {
            if (!window.confirm("Delete this follow-up?")) {
              e.preventDefault();
              return;
            }
            del.onSubmit(e);
          }}
        >
          <input type="hidden" name="id" value={id} />
          <Button type="submit" size="sm" variant="ghost" loading={del.pending}>Delete</Button>
        </form>
      )}
      {err && <span role="alert" className="text-label text-danger-ink">{err}</span>}
    </div>
  );
}
