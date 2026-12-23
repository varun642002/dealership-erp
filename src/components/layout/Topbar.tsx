"use client";

import { useSyncExternalStore } from "react";
import { Menu, Search } from "lucide-react";
import { Kbd } from "@/components/ui";
import type { Role } from "@/lib/permissions";
import { Breadcrumbs } from "./Breadcrumbs";
import type { Crumb, CreateLink } from "./nav";
import { QuickCreate } from "./QuickCreate";
import { UserMenu } from "./UserMenu";

const subscribe = () => () => {};
const isMac = () => /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);

export function Topbar({
  user,
  crumbs,
  creates,
  showSearch,
  onOpenMenu,
  onOpenSearch,
}: {
  user: { name: string; role: Role };
  crumbs: Crumb[];
  creates: CreateLink[];
  showSearch: boolean;
  onOpenMenu: () => void;
  onOpenSearch: () => void;
}) {
  const mac = useSyncExternalStore(subscribe, isMac, () => false);
  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-line bg-surface/80 px-3 backdrop-blur-md supports-[backdrop-filter]:bg-surface/70 sm:px-6">
      <button
        type="button"
        onClick={onOpenMenu}
        aria-label="Open menu"
        aria-controls="app-sidebar"
        className="flex size-9 shrink-0 items-center justify-center rounded-lg text-stone-600 transition-colors hover:bg-stone-100 lg:hidden"
      >
        <Menu size={20} />
      </button>
      <div className="min-w-0 flex-1">
        <Breadcrumbs crumbs={crumbs} />
      </div>
      {showSearch && (
        <>
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search pages and actions"
            className="hidden h-9 w-64 items-center gap-2 rounded-lg border border-line bg-surface-2 px-3 text-body text-faint shadow-xs transition-[border-color,box-shadow] duration-150 hover:border-line-strong hover:shadow-sm md:flex lg:w-72"
          >
            <Search size={15} aria-hidden />
            <span className="flex-1 text-left">Search or jump to...</span>
            <span className="flex items-center gap-0.5">
              <Kbd>{mac ? "\u2318" : "Ctrl"}</Kbd>
              <Kbd>K</Kbd>
            </span>
          </button>
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search pages and actions"
            className="flex size-9 shrink-0 items-center justify-center rounded-lg text-stone-600 transition-colors hover:bg-stone-100 md:hidden"
          >
            <Search size={18} />
          </button>
        </>
      )}
      <QuickCreate links={creates} />
      <UserMenu user={user} />
    </header>
  );
}
