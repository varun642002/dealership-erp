"use client";

import { startTransition, useActionState, useEffect, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { ActionResult } from "@/lib/action";

type State<T> = ActionResult<T> | null;

/**
 * Wraps a defineAction server action for a client form. Submits through onSubmit (instead of `<form action>`) so React
 * does not wipe the user's typed values when the action returns an error. Calls router.refresh() after a successful save.
 */
export function useCrmForm<T>(
  action: (prev: unknown, formData: FormData) => Promise<ActionResult<T>>,
  opts: { onSuccess?: (data: T | undefined) => void; refresh?: boolean } = {},
) {
  const router = useRouter();
  const [state, dispatch, pending] = useActionState<State<T>, FormData>(action, null);
  const { onSuccess, refresh = true } = opts;

  useEffect(() => {
    if (state?.ok) {
      if (refresh) router.refresh();
      onSuccess?.(state.data);
    }
    // state identity changes once per submission
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => dispatch(fd));
  }

  return { state, pending, onSubmit };
}

export function formError(state: State<unknown>): string | null {
  return state && !state.ok && state.error ? state.error : null;
}
