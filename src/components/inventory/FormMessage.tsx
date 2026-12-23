import { Alert } from "@/components/ui";
import type { ActionResult } from "@/lib/action";

export type FormState = ActionResult<unknown> | null;

export function FormError({ state }: { state: FormState }) {
  if (!state || state.ok || !state.error) return null;
  return <Alert tone="danger">{state.error}</Alert>;
}

export function FormSuccess({ state, children }: { state: FormState; children: React.ReactNode }) {
  if (!state?.ok) return null;
  return <Alert tone="success">{children}</Alert>;
}
