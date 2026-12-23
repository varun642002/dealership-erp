"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Truck } from "lucide-react";
import { Button, FormField, Input, Modal, SubmitButton } from "@/components/ui";
import type { ActionResult } from "@/lib/action";
import { markDelivered } from "@/app/(app)/sales/actions";

type State = ActionResult<unknown> | null;

function Body({ id, today, hasMachines, onClose }: { id: number; today: string; hasMachines: boolean; onClose: () => void }) {
  const router = useRouter();
  const [state, action] = useActionState<State, FormData>(markDelivered, null);
  useEffect(() => {
    if (!state?.ok) return;
    onClose();
    router.refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={id} />
      <FormField label="Delivery date" htmlFor="d-date" error={state?.fieldErrors?.date}>
        <Input id="d-date" name="date" type="date" required defaultValue={today} />
      </FormField>
      {hasMachines && <p className="text-xs text-stone-500">Warranty starts on the delivery date for each machine on this invoice.</p>}
      {state && !state.ok && state.error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <SubmitButton>Mark delivered</SubmitButton>
      </div>
    </form>
  );
}

export function DeliverButton({ id, today, hasMachines }: { id: number; today: string; hasMachines: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        <Truck size={16} />
        Mark delivered
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Mark as delivered">
        {open && <Body id={id} today={today} hasMachines={hasMachines} onClose={() => setOpen(false)} />}
      </Modal>
    </>
  );
}
