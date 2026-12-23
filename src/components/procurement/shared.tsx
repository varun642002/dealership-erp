"use client";

import { useEffect } from "react";
import { Alert, Badge, StatusBadge } from "@/components/ui";
import type { ActionResult } from "@/lib/action";

export type ActionState = ActionResult<unknown> | null;

export const INDIAN_STATES = [
  "Andhra Pradesh", "Assam", "Bihar", "Chhattisgarh", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jharkhand",
  "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Odisha", "Punjab", "Rajasthan", "Tamil Nadu", "Telangana",
  "Uttar Pradesh", "Uttarakhand", "West Bengal",
];

export function FormError({ state }: { state: ActionState }) {
  if (!state || state.ok || !state.error) return null;
  return <Alert tone="danger">{state.error}</Alert>;
}

/** Button row pinned to the bottom of a modal or slide-over body. Keep it inside the <form> so SubmitButton can read pending state. */
export function DialogActions({ children }: { children: React.ReactNode }) {
  return (
    <div className="sticky bottom-0 -mx-5 -mb-5 mt-6 flex items-center justify-end gap-2 border-t border-line-soft bg-surface-2 px-5 py-3">{children}</div>
  );
}

/** Runs `onDone` once each time an action finishes successfully. */
export function useOnSuccess(state: ActionState, onDone: () => void) {
  useEffect(() => {
    if (state?.ok) onDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
}

export function PoStatusBadge({ status }: { status: string }) {
  return <StatusBadge status={status} />;
}

export function PayStatusBadge({ status }: { status: string }) {
  return <StatusBadge status={status} label={status === "partial" ? "Partly paid" : undefined} />;
}

export function SourceBadge({ source }: { source: string }) {
  return source === "reorder_recommendation" ? <Badge tone="earth">Reorder</Badge> : <Badge>Manual</Badge>;
}
