"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Card, CardBody, FormField, Input, SubmitButton } from "@/components/ui";
import type { ActionResult } from "@/lib/action";
import { updateOwnCredential } from "./actions";

export function ChangeForm() {
  const [state, action] = useActionState<ActionResult<undefined> | null, FormData>(updateOwnCredential, null);
  const router = useRouter();
  const ok = state?.ok === true;

  useEffect(() => {
    if (!ok) return;
    const t = setTimeout(() => {
      router.push("/dashboard");
      router.refresh();
    }, 1200);
    return () => clearTimeout(t);
  }, [ok, router]);

  return (
    <Card>
      <CardBody>
        <form action={action} className="space-y-4">
          <FormField label="Current password" htmlFor="oldCred" error={state?.fieldErrors?.oldCred}>
            <Input id="oldCred" name="oldCred" type="password" autoComplete="current-password" required />
          </FormField>
          <FormField label="New password" htmlFor="newCred" error={state?.fieldErrors?.newCred} hint="At least 8 characters, with a letter and a digit.">
            <Input id="newCred" name="newCred" type="password" autoComplete="new-password" required />
          </FormField>
          <FormField label="Confirm new password" htmlFor="repeatCred" error={state?.fieldErrors?.repeatCred}>
            <Input id="repeatCred" name="repeatCred" type="password" autoComplete="new-password" required />
          </FormField>
          {state && !state.ok && state.error && !state.fieldErrors && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>
          )}
          {ok && <p role="status" className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-800">Password updated. Redirecting...</p>}
          <SubmitButton>Update password</SubmitButton>
        </form>
      </CardBody>
    </Card>
  );
}
