"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui";
import { cancelOrder, markOrdered } from "@/app/(app)/procurement/actions";
import { FormError, type ActionState } from "./shared";

/** Header actions for a purchase order. Render inside a flex-wrap actions row; errors take a full-width line. */
export function PoActions({ poId, status, paid }: { poId: number; status: string; paid: number }) {
  const [orderedState, orderedAction, orderedPending] = useActionState<ActionState, FormData>(markOrdered, null);
  const [cancelState, cancelAction, cancelPending] = useActionState<ActionState, FormData>(cancelOrder, null);
  const canCancel = (status === "draft" || status === "ordered") && paid === 0;
  const hasError = Boolean((orderedState && !orderedState.ok && orderedState.error) || (cancelState && !cancelState.ok && cancelState.error));
  return (
    <>
      {canCancel && (
        <form
          action={cancelAction}
          onSubmit={(e) => {
            if (!window.confirm("Cancel this purchase order? This cannot be undone.")) e.preventDefault();
          }}
        >
          <input type="hidden" name="poId" value={poId} />
          <Button type="submit" variant="secondary" loading={cancelPending} className="text-danger-ink hover:border-danger/40 hover:bg-danger-soft">
            {cancelPending ? "Cancelling..." : "Cancel order"}
          </Button>
        </form>
      )}
      {status === "draft" && (
        <form action={orderedAction}>
          <input type="hidden" name="poId" value={poId} />
          <Button type="submit" loading={orderedPending}>
            {orderedPending ? "Updating..." : "Mark ordered"}
          </Button>
        </form>
      )}
      {hasError && (
        <div className="w-full space-y-2">
          <FormError state={orderedState} />
          <FormError state={cancelState} />
        </div>
      )}
    </>
  );
}
