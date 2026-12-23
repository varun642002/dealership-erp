"use client";

import { useActionState, useState } from "react";
import { Eye, EyeOff, Lock, Mail } from "lucide-react";
import { login, type LoginState } from "@/lib/auth-actions";
import { Alert, Avatar, FormField, Input, SubmitButton } from "@/components/ui";
import { cn } from "@/lib/cn";

type DemoInfo = { users: { label: string; email: string }[]; fill: string } | null;

export function LoginForm({ next, demo }: { next: string; demo: DemoInfo }) {
  const [state, action] = useActionState<LoginState, FormData>(login, null);
  const [email, setEmail] = useState("");
  const [typed, setTyped] = useState("");
  const [visible, setVisible] = useState(false);

  return (
    <div>
      <form action={action} className="space-y-4">
        <input type="hidden" name="next" value={next} />
        <FormField label="Email" htmlFor="email">
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            required
            leadingIcon={<Mail size={16} />}
            placeholder="you@dealership.in"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="!h-11"
          />
        </FormField>
        <FormField label="Password" htmlFor="pw">
          <Input
            id="pw"
            name="pw"
            type={visible ? "text" : "password"}
            autoComplete="current-password"
            required
            leadingIcon={<Lock size={16} />}
            placeholder="Enter your password"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            className="!h-11"
            suffix={
              <button
                type="button"
                onClick={() => setVisible((v) => !v)}
                aria-label={visible ? "Hide password" : "Show password"}
                aria-pressed={visible}
                className="-mr-1.5 flex size-8 items-center justify-center rounded-md text-faint transition-colors hover:bg-stone-100 hover:text-stone-700"
              >
                {visible ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            }
          />
        </FormField>
        {state?.error && <Alert tone="danger">{state.error}</Alert>}
        <SubmitButton pendingText="Signing in..." size="lg" className="w-full">
          Sign in
        </SubmitButton>
      </form>
      {demo && (
        <div className="mt-8">
          <div className="mb-3 flex items-center gap-3">
            <span className="h-px flex-1 bg-line" />
            <p className="text-label text-muted">Demo accounts, one click to fill</p>
            <span className="h-px flex-1 bg-line" />
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {demo.users.map((u) => {
              const selected = email === u.email;
              return (
                <button
                  key={u.email}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    setEmail(u.email);
                    setTyped(demo.fill);
                  }}
                  className={cn(
                    "flex min-w-0 items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-[border-color,background-color,box-shadow,transform] duration-150 active:scale-[0.98]",
                    selected ? "border-brand-500 bg-brand-50 shadow-[0_0_0_3px_rgb(18_122_75/0.12)]" : "border-line bg-surface hover:border-line-strong hover:bg-surface-2",
                  )}
                >
                  <Avatar name={u.label} size="sm" />
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-medium leading-tight text-ink">{u.label}</span>
                    <span className="block truncate text-label text-muted">{u.email}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
