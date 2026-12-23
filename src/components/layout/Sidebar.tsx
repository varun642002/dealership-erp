"use client";

import Link from "next/link";
import { ChevronsLeft, ChevronsRight, KeyRound, LogOut, X } from "lucide-react";
import { Avatar } from "@/components/ui";
import { logout } from "@/lib/auth-actions";
import { cn } from "@/lib/cn";
import { ROLE_LABELS, type NavItem, type Role } from "@/lib/permissions";
import { BrandMark } from "./BrandMark";
import { activeHrefFor, groupNav, NavIcon } from "./nav";

export function Sidebar({
  user,
  nav,
  dealerName,
  pathname,
  collapsed,
  onToggleCollapsed,
  mobileOpen,
  onNavigate,
}: {
  user: { name: string; role: Role };
  nav: NavItem[];
  dealerName: string;
  pathname: string;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  mobileOpen: boolean;
  onNavigate: () => void;
}) {
  const activeHref = activeHrefFor(pathname, nav);
  const groups = groupNav(nav);
  // `lg:group-data-[collapsed]/sb:` = only when the desktop rail is collapsed. Mobile always shows the full drawer.
  return (
    <>
      {mobileOpen && <div aria-hidden className="fixed inset-0 z-30 animate-fade-in bg-ink-900/55 backdrop-blur-[2px] lg:hidden" onClick={onNavigate} />}
      <aside
        id="app-sidebar"
        aria-label="Primary"
        data-collapsed={collapsed || undefined}
        className={cn(
          "group/sb fixed inset-y-0 left-0 z-40 flex w-[min(288px,86vw)] flex-col bg-ink-800 text-white transition-[transform,width] duration-200 ease-out",
          "lg:sticky lg:top-0 lg:h-screen lg:w-[var(--sidebar-w)] lg:shrink-0 lg:translate-x-0 lg:data-[collapsed]:w-[var(--sidebar-w-collapsed)]",
          mobileOpen ? "translate-x-0 shadow-xl" : "-translate-x-full",
        )}
      >
        <div className="flex h-[60px] shrink-0 items-center justify-between gap-2 px-4 lg:group-data-[collapsed]/sb:justify-center lg:group-data-[collapsed]/sb:px-0">
          <Link href="/dashboard" onClick={onNavigate} className="flex min-w-0 items-center gap-3 rounded-xl" aria-label={`${dealerName} dashboard`}>
            <BrandMark />
            <span className="min-w-0 lg:group-data-[collapsed]/sb:hidden">
              <span className="block truncate text-[14px] font-semibold leading-tight tracking-tight text-white">{dealerName}</span>
              <span className="block text-[11.5px] leading-tight text-white/45">Dealership ERP</span>
            </span>
          </Link>
          <button type="button" onClick={onNavigate} aria-label="Close menu" className="flex size-8 items-center justify-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white lg:hidden">
            <X size={18} />
          </button>
        </div>

        <nav aria-label="Main navigation" className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 pb-3 pt-1 [scrollbar-color:rgb(255_255_255/0.14)_transparent]">
          {groups.map((g, gi) => (
            <div key={g.name} className={cn(gi > 0 && "mt-5 lg:group-data-[collapsed]/sb:mt-3")}>
              <p className="mb-1 px-3 text-[11.5px] font-medium text-white/40 lg:group-data-[collapsed]/sb:hidden">{g.label}</p>
              {gi > 0 && <div aria-hidden className="mx-3 mb-2 hidden h-px bg-white/10 lg:group-data-[collapsed]/sb:block" />}
              <ul className="space-y-0.5">
                {g.items.map((item) => {
                  const active = item.href === activeHref;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={onNavigate}
                        title={item.label}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "group/item relative flex h-9 items-center gap-3 rounded-lg px-3 text-[13.5px] font-medium outline-none transition-[color,background-color] duration-150 focus-visible:ring-2 focus-visible:ring-brand-400",
                          "lg:group-data-[collapsed]/sb:justify-center lg:group-data-[collapsed]/sb:px-0",
                          active ? "bg-white/[0.11] text-white" : "text-white/65 hover:bg-white/[0.06] hover:text-white",
                        )}
                      >
                        {active && <span aria-hidden className="absolute -left-3 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-brand-400 lg:group-data-[collapsed]/sb:left-[-12px]" />}
                        <NavIcon name={item.icon} size={18} className={cn("shrink-0 transition-colors duration-150", active ? "text-brand-300" : "text-white/50 group-hover/item:text-white/80")} />
                        <span className="truncate lg:group-data-[collapsed]/sb:sr-only">{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="shrink-0 border-t border-white/10 p-3">
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-pressed={collapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="mb-2 hidden h-8 w-full items-center gap-3 rounded-lg px-3 text-[13px] text-white/50 transition-colors hover:bg-white/[0.06] hover:text-white lg:flex lg:group-data-[collapsed]/sb:justify-center lg:group-data-[collapsed]/sb:px-0"
          >
            {collapsed ? <ChevronsRight size={17} strokeWidth={1.75} /> : <ChevronsLeft size={17} strokeWidth={1.75} />}
            <span className="lg:group-data-[collapsed]/sb:sr-only">Collapse</span>
          </button>
          <div className="flex items-center gap-3 rounded-xl bg-white/[0.06] p-2 lg:group-data-[collapsed]/sb:flex-col lg:group-data-[collapsed]/sb:bg-transparent lg:group-data-[collapsed]/sb:p-0">
            <Avatar name={user.name} size="md" className="!bg-brand-500/25 !text-brand-200" />
            <div className="min-w-0 flex-1 lg:group-data-[collapsed]/sb:hidden">
              <p className="truncate text-[13px] font-medium leading-tight text-white">{user.name}</p>
              <p className="mt-0.5 truncate text-[11.5px] leading-tight text-white/50">{ROLE_LABELS[user.role]}</p>
            </div>
            <div className="flex items-center gap-0.5 lg:group-data-[collapsed]/sb:flex-col">
              <Link href="/account/password" onClick={onNavigate} title="Change password" aria-label="Change password" className="flex size-8 items-center justify-center rounded-lg text-white/55 transition-colors hover:bg-white/10 hover:text-white">
                <KeyRound size={16} strokeWidth={1.75} />
              </Link>
              <form action={logout}>
                <button type="submit" title="Sign out" aria-label="Sign out" className="flex size-8 items-center justify-center rounded-lg text-white/55 transition-colors hover:bg-white/10 hover:text-red-300">
                  <LogOut size={16} strokeWidth={1.75} />
                </button>
              </form>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
