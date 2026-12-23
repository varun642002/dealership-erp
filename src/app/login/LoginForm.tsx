"use client";

import { useActionState, useState } from "react";
import { login, type LoginState } from "@/lib/auth-actions";
import { Card, CardBody, FormField, Input, SubmitButton } from "@/components/ui";

type DemoInfo = { users: { label: string; email: string }[]; fill: string } | null;

export function LoginForm({ next, demo }: { next: string; demo: DemoInfo }) {
  const [state, action] = useActionState<LoginState, FormData>(login, null);
  const [email, setEmail] = useState("");
  const [typed, setTyped] = useState("");

  return (
    <Card>
      <CardBody>
        <form action={action} className="space-y-4">
          <input type="hidden" name="next" value={next} />
          <FormField label="Email" htmlFor="email">
            <Input id="email" name="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </FormField>
          <FormField label="Password" htmlFor="pw">
            <Input id="pw" name="pw" type="password" autoComplete="current-password" required value={typed} onChange={(e) => setTyped(e.target.value)} />
          </FormField>
          {state?.error && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {state.error}
            </p>
          )}
          <SubmitButton pendingText="Signing in..." className="w-full">
            Sign in
          </SubmitButton>
        </form>
        {demo && (
        <div className="mt-6 border-t border-stone-100 pt-4">
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-stone-500">Demo accounts (one click fill)</p>
          <div className="grid grid-cols-2 gap-2">
            {demo.users.map((u) => (
              <button
                key={u.email}
                type="button"
                onClick={() => {
                  setEmail(u.email);
                  setTyped(demo.fill);
                }}
                className="rounded-lg border border-stone-200 px-2 py-1.5 text-left text-xs hover:border-brand-400 hover:bg-brand-50"
              >
                <span className="block font-medium text-stone-800">{u.label}</span>
                <span className="block text-stone-500">{u.email}</span>
              </button>
            ))}
          </div>
        </div>
        )}
      </CardBody>
    </Card>
  );
}
