"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import type { ActionResult } from "@/lib/action";
import type { FormState } from "./FormMessage";

type ActionFn = (prev: FormState, formData: FormData) => Promise<ActionResult<unknown>>;

/**
 * Form bound to a defineAction server action. Submits via startTransition (so React does not wipe the fields when the
 * server returns a validation error), refreshes the page data on success and optionally clears the form.
 */
export function ActionForm({
  action,
  resetOnSuccess = false,
  onSuccess,
  className,
  children,
}: {
  action: ActionFn;
  resetOnSuccess?: boolean;
  onSuccess?: (state: ActionResult<unknown>) => void;
  className?: string;
  children: (s: { state: FormState; pending: boolean; fe: Record<string, string> | undefined }) => React.ReactNode;
}) {
  const [state, dispatch, pending] = useActionState<FormState, FormData>(action, null);
  const ref = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const onSuccessRef = useRef(onSuccess);
  useEffect(() => {
    onSuccessRef.current = onSuccess;
  });
  useEffect(() => {
    if (!state?.ok) return;
    if (resetOnSuccess) ref.current?.reset();
    router.refresh();
    onSuccessRef.current?.(state);
  }, [state, resetOnSuccess, router]);

  return (
    <form
      ref={ref}
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => dispatch(fd));
      }}
    >
      {children({ state, pending, fe: state?.fieldErrors })}
    </form>
  );
}
