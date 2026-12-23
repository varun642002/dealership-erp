"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Truck } from "lucide-react";
import { Alert, Button, FormField, Input, Modal, SubmitButton } from "@/components/ui";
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
      <FormField label="Delivery date" htmlFor="d-date" error={state?.fieldErrors?.date} required>
        <Input id="d-date" name="date" type="date" required defaultValue={today} invalid={Boolean(state?.fieldErrors?.date)} />
      </FormField>
      {hasMachines && <Alert tone="info">Warranty starts on the delivery date for each machine on this invoice.</Alert>}
      {state && !state.ok && state.error && <Alert tone="danger">{state.error}</Alert>}
      <div className="flex justify-end gap-2 border-t border-line-soft pt-4">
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
      <Modal open={open} onClose={() => setOpen(false)} title="Mark as delivered" description="Record the day the customer received the goods.">
        {open && <Body id={id} today={today} hasMachines={hasMachines} onClose={() => setOpen(false)} />}
      </Modal>
    </>
  );
}
