"use client";

import { useActionState, useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { KeyRound, Pencil, Power, UserPlus, Users } from "lucide-react";
import {
  Avatar,
  Badge,
  Button,
  EmptyRow,
  FormField,
  Input,
  Modal,
  PageHeader,
  ResultCount,
  SearchInput,
  Select,
  SlideOver,
  StatCard,
  SubmitButton,
  Table,
  TableCard,
  TBody,
  TD,
  TH,
  THead,
  Toolbar,
  TR,
} from "@/components/ui";
import type { ActionResult } from "@/lib/action";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/dates";
import { ROLE_LABELS, type Role } from "@/lib/permissions";
import { createUser, resetUserCredential, setUserActive, updateUser } from "./actions";
import { DialogActions, FormError } from "@/components/procurement/shared";
import { menuItemClass, RowMenu } from "./RowMenu";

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
      <FormField label="Full name" htmlFor="n-name" error={fe?.name} required>
        <Input id="n-name" name="name" required />
      </FormField>
      <FormField label="Email" htmlFor="n-email" error={fe?.email} required>
        <Input id="n-email" name="email" type="email" required />
      </FormField>
      <FormField label="Role" htmlFor="n-role" error={fe?.role}>
        <Select id="n-role" name="role" defaultValue="sales">
          {roles.map((r) => (
            <option key={r} value={r}>{ROLE_LABELS[r]}</option>
          ))}
        </Select>
      </FormField>
      <FormField label="Temporary password" htmlFor="n-init" error={fe?.initialCred} hint="The user must change it at first sign-in." required>
        <Input id="n-init" name="initialCred" type="text" autoComplete="off" required />
      </FormField>
      <FormError state={state} />
      <DialogActions>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <SubmitButton>Create user</SubmitButton>
      </DialogActions>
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
      <FormField label="Full name" htmlFor="e-name" error={fe?.name} required>
        <Input id="e-name" name="name" defaultValue={user.name} required />
      </FormField>
      <FormField label="Email" htmlFor="e-email" error={fe?.email} required>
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
      <DialogActions>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <SubmitButton>Save changes</SubmitButton>
      </DialogActions>
    </form>
  );
}

function ResetForm({ user, onClose }: { user: UserRowData; onClose: () => void }) {
  const [state, action] = useActionState<State, FormData>(resetUserCredential, null);
  useCloseOnSuccess(state, onClose);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={user.id} />
      <div className="flex items-center gap-3 rounded-lg border border-line bg-surface-2 px-3.5 py-3">
        <Avatar name={user.name} size="sm" />
        <div className="min-w-0">
          <p className="truncate text-body font-medium text-ink">{user.name}</p>
          <p className="truncate text-small text-muted">{user.email}</p>
        </div>
      </div>
      <p className="text-body text-muted">Set a temporary password. {user.name.split(" ")[0]} will be asked to change it at next sign-in.</p>
      <FormField label="Temporary password" htmlFor="r-init" error={state?.fieldErrors?.initialCred} hint="At least 8 characters, with a letter and a digit." required>
        <Input id="r-init" name="initialCred" type="text" autoComplete="off" required />
      </FormField>
      <FormError state={state} />
      <DialogActions>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <SubmitButton>Reset password</SubmitButton>
      </DialogActions>
    </form>
  );
}

function ToggleActive({ user, close }: { user: UserRowData; close: () => void }) {
  const [state, action] = useActionState<State, FormData>(setUserActive, null);
  useCloseOnSuccess(state, close);
  return (
    <form action={action}>
      <input type="hidden" name="id" value={user.id} />
      <input type="hidden" name="active" value={user.active ? "" : "true"} />
      <ToggleButton active={user.active === 1} />
      {state && !state.ok && state.error && (
        <p role="alert" className="px-2.5 pb-1.5 pt-0.5 text-small text-danger-ink">
          {state.error}
        </p>
      )}
    </form>
  );
}

function ToggleButton({ active }: { active: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" role="menuitem" disabled={pending} className={cn(menuItemClass, active && "text-danger-ink hover:bg-danger-soft focus-visible:bg-danger-soft [&_svg]:text-danger-ink")}>
      <Power /> {pending ? "Updating..." : active ? "Deactivate" : "Activate"}
    </button>
  );
}

function isLocked(u: UserRowData) {
  return Boolean(u.locked_until) && new Date(u.locked_until as string).getTime() > Date.now();
}

function StatusCell({ u }: { u: UserRowData }) {
  const locked = u.active === 1 && isLocked(u);
  const tone = !u.active ? "bg-neutral" : locked ? "bg-warning" : "bg-success";
  const label = !u.active ? "Deactivated" : locked ? "Locked" : "Active";
  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
      <span className="inline-flex items-center gap-1.5 text-body text-ink">
        <span aria-hidden className={cn("size-2 rounded-full", tone)} />
        {label}
      </span>
      {u.must_change_pw === 1 && (
        <Badge tone="warning" size="sm" dot={false}>
          Must change password
        </Badge>
      )}
    </div>
  );
}

export function UsersManager({ users, meId, roles }: { users: UserRowData[]; meId: number; roles: Role[] }) {
  const [mode, setMode] = useState<Mode>(null);
  const [q, setQ] = useState("");
  const [role, setRole] = useState<Role | "">("");
  const close = () => setMode(null);

  const needle = q.trim().toLowerCase();
  const shown = users.filter((u) => (!role || u.role === role) && (!needle || u.name.toLowerCase().includes(needle) || u.email.toLowerCase().includes(needle)));
  const activeCount = users.filter((u) => u.active).length;
  const pendingPw = users.filter((u) => u.active && u.must_change_pw === 1).length;
  const presentRoles = roles.filter((r) => users.some((u) => u.role === r));

  return (
    <>
      <PageHeader
        title="Users & roles"
        description="Create staff accounts, assign roles, reset passwords and deactivate access."
        actions={
          <Button onClick={() => setMode({ type: "new" })}>
            <UserPlus size={16} /> New user
          </Button>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Total users" value={users.length} icon={<Users />} iconTone="info" />
        <StatCard label="Active" value={activeCount} hint={`${users.length - activeCount} deactivated`} icon={<Power />} iconTone="success" />
        <StatCard label="Awaiting first sign-in" value={pendingPw} hint="Must change password" icon={<KeyRound />} iconTone={pendingPw > 0 ? "warning" : "neutral"} />
      </div>

      <TableCard
        toolbar={
          <div className="space-y-3">
            <Toolbar>
              <SearchInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or email" aria-label="Search users" />
              <ResultCount>
                {shown.length} of {users.length} user{users.length === 1 ? "" : "s"}
              </ResultCount>
            </Toolbar>
            {presentRoles.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-0.5" role="group" aria-label="Filter by role">
                <RoleChip active={role === ""} onClick={() => setRole("")}>
                  All roles
                </RoleChip>
                {presentRoles.map((r) => (
                  <RoleChip key={r} active={role === r} onClick={() => setRole(r)} count={users.filter((u) => u.role === r).length}>
                    {ROLE_LABELS[r]}
                  </RoleChip>
                ))}
              </div>
            )}
          </div>
        }
      >
        <Table>
          <THead>
            <TR>
              <TH>User</TH>
              <TH>Role</TH>
              <TH>Status</TH>
              <TH>Last sign-in</TH>
              <TH className="w-14">
                <span className="sr-only">Actions</span>
              </TH>
            </TR>
          </THead>
          <TBody>
            {shown.length === 0 && (
              <EmptyRow
                cols={5}
                icon={<Users />}
                title={users.length === 0 ? "No users yet" : "No users match"}
                action={
                  users.length === 0 ? (
                    <Button size="sm" onClick={() => setMode({ type: "new" })}>
                      New user
                    </Button>
                  ) : (
                    <Button size="sm" variant="secondary" onClick={() => { setQ(""); setRole(""); }}>
                      Clear filters
                    </Button>
                  )
                }
              >
                {users.length === 0 ? "Create the first staff account to get started." : "Try a different name, email or role."}
              </EmptyRow>
            )}
            {shown.map((u) => (
              <TR key={u.id}>
                <TD>
                  <div className="flex items-center gap-3">
                    <Avatar name={u.name} size="md" className={cn(!u.active && "opacity-50 grayscale")} />
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 truncate font-medium text-ink">
                        {u.name}
                        {u.id === meId && (
                          <Badge tone="neutral" size="sm" dot={false}>
                            You
                          </Badge>
                        )}
                      </p>
                      <p className="truncate text-small text-muted">{u.email}</p>
                    </div>
                  </div>
                </TD>
                <TD>
                  <Badge tone="earth" dot={false}>
                    {ROLE_LABELS[u.role]}
                  </Badge>
                </TD>
                <TD>
                  <StatusCell u={u} />
                </TD>
                <TD className="whitespace-nowrap text-muted">{formatDateTime(u.last_login_at) || "Never"}</TD>
                <TD align="right">
                  <RowMenu label={`Actions for ${u.name}`}>
                    {(closeMenu) => (
                      <>
                        <button
                          type="button"
                          role="menuitem"
                          className={menuItemClass}
                          onClick={() => {
                            closeMenu();
                            setMode({ type: "edit", user: u });
                          }}
                        >
                          <Pencil /> Edit details
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          className={menuItemClass}
                          onClick={() => {
                            closeMenu();
                            setMode({ type: "reset", user: u });
                          }}
                        >
                          <KeyRound /> Reset password
                        </button>
                        <div className="my-1 h-px bg-line-soft" />
                        <ToggleActive user={u} close={closeMenu} />
                      </>
                    )}
                  </RowMenu>
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </TableCard>

      <SlideOver open={mode?.type === "new"} onClose={close} title="New user" description="Create a staff account with a temporary password.">
        {mode?.type === "new" && <NewUserForm roles={roles} onClose={close} />}
      </SlideOver>
      <SlideOver open={mode?.type === "edit"} onClose={close} title="Edit user" description="Change the name, email or role.">
        {mode?.type === "edit" && <EditUserForm key={mode.user.id} user={mode.user} roles={roles} isMe={mode.user.id === meId} onClose={close} />}
      </SlideOver>
      <Modal open={mode?.type === "reset"} onClose={close} title="Reset password">
        {mode?.type === "reset" && <ResetForm key={mode.user.id} user={mode.user} onClose={close} />}
      </Modal>
    </>
  );
}

function RoleChip({ active, onClick, count, children }: { active: boolean; onClick: () => void; count?: number; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition-colors duration-150",
        active ? "border-brand-600 bg-brand-600 text-white" : "border-line-strong bg-surface text-stone-700 hover:border-stone-400 hover:bg-stone-50",
      )}
    >
      {children}
      {count !== undefined && <span className={cn("tabular-nums", active ? "text-white/80" : "text-faint")}>{count}</span>}
    </button>
  );
}
