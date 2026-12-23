"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui";
import { cancelOrder, markOrdered } from "@/app/(app)/procurement/actions";
import { FormError, type ActionState } from "./shared";

export function PoActions({ poId, status, paid }: { poId: number; status: string; paid: number }) {
  const [orderedState, orderedAction, orderedPending] = useActionState<ActionState, FormData>(markOrdered, null);
  const [cancelState, cancelAction, cancelPending] = useActionState<ActionState, FormData>(cancelOrder, null);
  const canCancel = (status === "draft" || status === "ordered") && paid === 0;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {status === "draft" && (
          <form action={orderedAction}>
            <input type="hidden" name="poId" value={poId} />
            <Button type="submit" disabled={orderedPending}>
              {orderedPending ? "Updating..." : "Mark ordered"}
            </Button>
          </form>
        )}
        {canCancel && (
          <form
            action={cancelAction}
            onSubmit={(e) => {
              if (!window.confirm("Cancel this purchase order? This cannot be undone.")) e.preventDefault();
            }}
          >
            <input type="hidden" name="poId" value={poId} />
            <Button type="submit" variant="secondary" disabled={cancelPending}>
              {cancelPending ? "Cancelling..." : "Cancel order"}
            </Button>
          </form>
        )}
      </div>
      <FormError state={orderedState} />
      <FormError state={cancelState} />
    </div>
  );
}
