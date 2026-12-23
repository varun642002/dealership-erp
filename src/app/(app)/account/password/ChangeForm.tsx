"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Lock } from "lucide-react";
import { Alert, Card, FormField, Input, SubmitButton } from "@/components/ui";
import type { ActionResult } from "@/lib/action";
import { updateOwnCredential } from "./actions";

function Reveal({ shown, onToggle }: { shown: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={shown ? "Hide passwords" : "Show passwords"}
      aria-pressed={shown}
      className="-mr-1.5 flex size-8 items-center justify-center rounded-md text-faint transition-colors hover:bg-stone-100 hover:text-stone-700"
    >
      {shown ? <EyeOff size={16} /> : <Eye size={16} />}
    </button>
  );
}

export function ChangeForm() {
  const [state, action] = useActionState<ActionResult<undefined> | null, FormData>(updateOwnCredential, null);
  const router = useRouter();
  const ok = state?.ok === true;
  const [visible, setVisible] = useState(false);
  const type = visible ? "text" : "password";

  useEffect(() => {
    if (!ok) return;
    const t = setTimeout(() => {
      router.push("/dashboard");
      router.refresh();
    }, 1200);
    return () => clearTimeout(t);
  }, [ok, router]);

  return (
    <Card padding="lg">
      <form action={action} className="space-y-4">
        <FormField label="Current password" htmlFor="oldCred" error={state?.fieldErrors?.oldCred}>
          <Input
            id="oldCred"
            name="oldCred"
            type={type}
            autoComplete="current-password"
            required
            leadingIcon={<Lock size={16} />}
            invalid={!!state?.fieldErrors?.oldCred}
            className="!h-11"
            suffix={<Reveal shown={visible} onToggle={() => setVisible((v) => !v)} />}
          />
        </FormField>
        <div className="h-px bg-line-soft" />
        <FormField label="New password" htmlFor="newCred" error={state?.fieldErrors?.newCred} hint="At least 8 characters, with a letter and a digit.">
          <Input id="newCred" name="newCred" type={type} autoComplete="new-password" required leadingIcon={<Lock size={16} />} invalid={!!state?.fieldErrors?.newCred} className="!h-11" />
        </FormField>
        <FormField label="Confirm new password" htmlFor="repeatCred" error={state?.fieldErrors?.repeatCred}>
          <Input id="repeatCred" name="repeatCred" type={type} autoComplete="new-password" required leadingIcon={<Lock size={16} />} invalid={!!state?.fieldErrors?.repeatCred} className="!h-11" />
        </FormField>
        {state && !state.ok && state.error && !state.fieldErrors && <Alert tone="danger">{state.error}</Alert>}
        {ok && <Alert tone="success">Password updated. Redirecting...</Alert>}
        <SubmitButton size="lg" pendingText="Updating..." className="w-full">
          Update password
        </SubmitButton>
      </form>
    </Card>
  );
}
