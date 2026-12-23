"use client";

import Link from "next/link";
import { ChevronDown, KeyRound, LogOut } from "lucide-react";
import { Avatar } from "@/components/ui";
import { logout } from "@/lib/auth-actions";
import { ROLE_LABELS, type Role } from "@/lib/permissions";
import { Popover } from "./Popover";

export function UserMenu({ user }: { user: { name: string; role: Role } }) {
  return (
    <Popover
      label="Account menu"
      buttonClassName="flex h-9 items-center gap-2 rounded-xl pl-1 pr-1.5 transition-colors duration-150 hover:bg-stone-100 sm:pr-2"
      button={
        <>
          <Avatar name={user.name} size="sm" />
          <span className="hidden max-w-32 truncate text-body font-medium text-ink md:block">{user.name.split(" ")[0]}</span>
          <ChevronDown size={14} className="hidden text-faint sm:block" />
        </>
      }
      panelClassName="w-60"
    >
      {(close) => (
        <>
          <div className="flex items-center gap-3 px-2.5 py-2">
            <Avatar name={user.name} size="md" />
            <div className="min-w-0">
              <p className="truncate text-body font-medium text-ink">{user.name}</p>
              <p className="truncate text-label text-muted">{ROLE_LABELS[user.role]}</p>
            </div>
          </div>
          <div className="my-1 h-px bg-line-soft" />
          <Link href="/account/password" role="menuitem" onClick={close} className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-body text-stone-700 outline-none transition-colors hover:bg-stone-100 focus-visible:bg-stone-100">
            <KeyRound size={16} strokeWidth={1.75} /> Change password
          </Link>
          <form action={logout}>
            <button type="submit" role="menuitem" className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-body text-danger-ink outline-none transition-colors hover:bg-danger-soft focus-visible:bg-danger-soft">
              <LogOut size={16} strokeWidth={1.75} /> Sign out
            </button>
          </form>
        </>
      )}
    </Popover>
  );
}
