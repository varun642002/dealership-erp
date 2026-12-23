"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Button, type ButtonSize, type ButtonVariant } from "@/components/ui";
import type { ActionResult } from "@/lib/action";

type AnyAction = (prev: unknown, formData: FormData) => Promise<ActionResult<unknown>>;
type State = ActionResult<unknown> | null;

/**
 * One-click server action (status change, confirm, deliver, cancel...). Shows the error inline, refreshes the page on success
 * and optionally navigates to `${redirectBase}${data.id}`.
 */
export function ActionButton({
  action,
  fields,
  label,
  pendingText = "Working...",
  variant = "secondary",
  size = "md",
  confirm,
  redirectBase,
  className,
}: {
  action: AnyAction;
  fields: Record<string, string | number>;
  label: React.ReactNode;
  pendingText?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  confirm?: string;
  redirectBase?: string;
  className?: string;
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState<State, FormData>(action, null);

  useEffect(() => {
    if (!state?.ok) return;
    const id = (state.data as { id?: number } | undefined)?.id;
    if (redirectBase && id) router.push(`${redirectBase}${id}`);
    else router.refresh();
  }, [state, redirectBase, router]);

  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
      className={className}
    >
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={String(v)} />
      ))}
      <Button type="submit" variant={variant} size={size} disabled={pending}>
        {pending ? pendingText : label}
      </Button>
      {state && !state.ok && state.error && (
        <p role="alert" className="mt-1 max-w-xs text-label text-danger-ink">
          {state.error}
        </p>
      )}
    </form>
  );
}
