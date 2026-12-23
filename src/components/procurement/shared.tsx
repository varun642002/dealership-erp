"use client";

import { useEffect } from "react";
import { Badge, type Tone } from "@/components/ui";
import type { ActionResult } from "@/lib/action";

export type ActionState = ActionResult<unknown> | null;

export const INDIAN_STATES = [
  "Andhra Pradesh", "Assam", "Bihar", "Chhattisgarh", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jharkhand",
  "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Odisha", "Punjab", "Rajasthan", "Tamil Nadu", "Telangana",
  "Uttar Pradesh", "Uttarakhand", "West Bengal",
];

export function FormError({ state }: { state: ActionState }) {
  if (!state || state.ok || !state.error) return null;
  return (
    <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
      {state.error}
    </p>
  );
}

/** Runs `onDone` once each time an action finishes successfully. */
export function useOnSuccess(state: ActionState, onDone: () => void) {
  useEffect(() => {
    if (state?.ok) onDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
}

const PO_TONES: Record<string, Tone> = { draft: "gray", ordered: "blue", received: "green", cancelled: "red" };
const PO_LABELS: Record<string, string> = { draft: "Draft", ordered: "Ordered", received: "Received", cancelled: "Cancelled" };

export function PoStatusBadge({ status }: { status: string }) {
  return <Badge tone={PO_TONES[status] ?? "gray"}>{PO_LABELS[status] ?? status}</Badge>;
}

const PAY_TONES: Record<string, Tone> = { unpaid: "red", partial: "amber", paid: "green" };

export function PayStatusBadge({ status }: { status: string }) {
  return <Badge tone={PAY_TONES[status] ?? "gray"}>{status.charAt(0).toUpperCase() + status.slice(1)}</Badge>;
}

export function SourceBadge({ source }: { source: string }) {
  return source === "reorder_recommendation" ? <Badge tone="earth">Reorder</Badge> : <Badge>Manual</Badge>;
}
