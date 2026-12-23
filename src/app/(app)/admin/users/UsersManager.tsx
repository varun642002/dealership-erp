"use client";

import { useActionState, useEffect, useState } from "react";
import { Badge, Button, Card, EmptyRow, FormField, Input, Modal, Select, SubmitButton, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import type { ActionResult } from "@/lib/action";
import { formatDateTime } from "@/lib/dates";
import { ROLE_LABELS, type Role } from "@/lib/permissions";
import { createUser, resetUserCredential, setUserActive, updateUser } from "./actions";

export type UserRowData = {
  id: number;
  name: string;
  email: string;
  role: Role;
  active: number;
  must_change_pw: number;
  last_login_at: string | null;
  locked_until: string | null;
};

type Mode = { type: "new" } | { type: "edit"; user: UserRowData } | { type: "reset"; user: UserRowData } | null;
type State = ActionResult<unknown> | null;

function FormError({ state }: { state: State }) {
  if (!state || state.ok || !state.error) return null;
  return (
    <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
      {state.error}
    </p>
  );
}

function useCloseOnSuccess(state: State, onClose: () => void) {
  const ok = state?.ok === true;
  useEffect(() => {
    if (ok) onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ok, state]);
}

function NewUserForm({ roles, onClose }: { roles: Role[]; onClose: () => void }) {
  const [state, action] = useActionState<State, FormData>(createUser, null);
  useCloseOnSuccess(state, onClose);
  const fe = state?.fieldErrors;
  return (
    <form action={action} className="space-y-4">
      <FormField label="Full name" htmlFor="n-name" error={fe?.name}>
        <Input id="n-name" name="name" required />
      </FormField>
      <FormField label="Email" htmlFor="n-email" error={fe?.email}>
        <Input id="n-email" name="email" type="email" required />
      </FormField>
      <FormField label="Role" htmlFor="n-role" error={fe?.role}>
        <Select id="n-role" name="role" defaultValue="sales">
          {roles.map((r) => (
            <option key={r} value={r}>{ROLE_LABELS[r]}</option>
          ))}
        </Select>
      </FormField>
      <FormField label="Temporary password" htmlFor="n-init" error={fe?.initialCred} hint="The user must change it at first sign-in.">
        <Input id="n-init" name="initialCred" type="text" autoComplete="off" required />
      </FormField>
      <FormError state={state} />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <SubmitButton>Create user</SubmitButton>
      </div>
    </form>
  );
}

function EditUserForm({ user, roles, isMe, onClose }: { user: UserRowData; roles: Role[]; isMe: boolean; onClose: () => void }) {
  const [state, action] = useActionState<State, FormData>(updateUser, null);
  useCloseOnSuccess(state, onClose);
  const fe = state?.fieldErrors;
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={user.id} />
      <FormField label="Full name" htmlFor="e-name" error={fe?.name}>
        <Input id="e-name" name="name" defaultValue={user.name} required />
      </FormField>
      <FormField label="Email" htmlFor="e-email" error={fe?.email}>
        <Input id="e-email" name="email" type="email" defaultValue={user.email} required />
      </FormField>
      <FormField label="Role" htmlFor="e-role" error={fe?.role} hint={isMe ? "You cannot change your own role." : undefined}>
        <Select id="e-role" name="role" defaultValue={user.role}>
          {roles.map((r) => (
            <option key={r} value={r}>{ROLE_LABELS[r]}</option>
          ))}
        </Select>
      </FormField>
      <FormError state={state} />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <SubmitButton>Save changes</SubmitButton>
      </div>
    </form>
  );
}

function ResetForm({ user, onClose }: { user: UserRowData; onClose: () => void }) {
  const [state, action] = useActionState<State, FormData>(resetUserCredential, null);
  useCloseOnSuccess(state, onClose);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={user.id} />
      <p className="text-sm text-stone-600">
        Set a temporary password for <strong>{user.name}</strong>. They will be asked to change it at next sign-in.
      </p>
      <FormField label="Temporary password" htmlFor="r-init" error={state?.fieldErrors?.initialCred} hint="At least 8 characters, with a letter and a digit.">
        <Input id="r-init" name="initialCred" type="text" autoComplete="off" required />
      </FormField>
      <FormError state={state} />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <SubmitButton>Reset password</SubmitButton>
      </div>
    </form>
  );
}

function ToggleActive({ user }: { user: UserRowData }) {
  const [state, action] = useActionState<State, FormData>(setUserActive, null);
  return (
    <form action={action} className="inline">
      <input type="hidden" name="id" value={user.id} />
      <input type="hidden" name="active" value={user.active ? "" : "true"} />
      <SubmitButton variant={user.active ? "ghost" : "secondary"} pendingText="..." className="!px-2 !py-1 text-xs">
        {user.active ? "Deactivate" : "Activate"}
      </SubmitButton>
      {state && !state.ok && state.error && <span role="alert" className="ml-2 text-xs text-red-600">{state.error}</span>}
    </form>
  );
}

export function UsersManager({ users, meId, roles }: { users: UserRowData[]; meId: number; roles: Role[] }) {
  const [mode, setMode] = useState<Mode>(null);
  const close = () => setMode(null);

  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button onClick={() => setMode({ type: "new" })}>New user</Button>
      </div>
      <Card>
        <Table>
          <THead>
            <TR>
              <TH>Name</TH>
              <TH>Email</TH>
              <TH>Role</TH>
              <TH>Status</TH>
              <TH>Last sign-in</TH>
              <TH className="text-right">Actions</TH>
            </TR>
          </THead>
          <TBody>
            {users.length === 0 && <EmptyRow cols={6} />}
            {users.map((u) => (
              <TR key={u.id}>
                <TD className="font-medium text-stone-900">
                  {u.name} {u.id === meId && <span className="text-xs text-stone-400">(you)</span>}
                </TD>
                <TD>{u.email}</TD>
                <TD><Badge tone="earth">{ROLE_LABELS[u.role]}</Badge></TD>
                <TD>
                  {u.active ? <Badge tone="green">Active</Badge> : <Badge tone="red">Deactivated</Badge>}
                  {u.must_change_pw === 1 && <Badge tone="amber" className="ml-1">Must change password</Badge>}
                </TD>
                <TD className="text-stone-500">{formatDateTime(u.last_login_at) || "Never"}</TD>
                <TD className="text-right whitespace-nowrap">
                  <Button size="sm" variant="ghost" onClick={() => setMode({ type: "edit", user: u })}>Edit</Button>
                  <Button size="sm" variant="ghost" onClick={() => setMode({ type: "reset", user: u })}>Reset password</Button>
                  <ToggleActive user={u} />
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>

      <Modal open={mode?.type === "new"} onClose={close} title="New user">
        {mode?.type === "new" && <NewUserForm roles={roles} onClose={close} />}
      </Modal>
      <Modal open={mode?.type === "edit"} onClose={close} title="Edit user">
        {mode?.type === "edit" && <EditUserForm key={mode.user.id} user={mode.user} roles={roles} isMe={mode.user.id === meId} onClose={close} />}
      </Modal>
      <Modal open={mode?.type === "reset"} onClose={close} title="Reset password">
        {mode?.type === "reset" && <ResetForm key={mode.user.id} user={mode.user} onClose={close} />}
      </Modal>
    </>
  );
}
