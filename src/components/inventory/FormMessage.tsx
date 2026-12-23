import type { ActionResult } from "@/lib/action";

export type FormState = ActionResult<unknown> | null;

export function FormError({ state }: { state: FormState }) {
  if (!state || state.ok || !state.error) return null;
  return (
    <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
      {state.error}
    </p>
  );
}

export function FormSuccess({ state, children }: { state: FormState; children: React.ReactNode }) {
  if (!state?.ok) return null;
  return (
    <p role="status" className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">
      {children}
    </p>
  );
}
