"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertTriangle, ArrowLeftRight, Banknote, CalendarClock, SlidersHorizontal, Tags, Undo2,
  BarChart3, BookOpen, Boxes, ClipboardCheck, ClipboardList, FileInput, FileText, HandCoins, IndianRupee,
  Landmark, LayoutDashboard, LineChart, LogOut, Menu, MessageSquare, PackagePlus, PackageSearch, Receipt,
  ScrollText, Settings, ShieldCheck, ShoppingCart, Tractor, TrendingUp, Truck, UserCog, Users, Wallet, Wrench, X,
  type LucideIcon,
} from "lucide-react";
import { logout } from "@/lib/auth-actions";
import { ROLE_LABELS, type NavItem, type Role } from "@/lib/permissions";
import { Badge } from "@/components/ui";
import { cn } from "@/lib/cn";

const ICONS: Record<string, LucideIcon> = {
  AlertTriangle, ArrowLeftRight, Banknote, CalendarClock, SlidersHorizontal, Tags, Undo2,
  BarChart3, BookOpen, Boxes, ClipboardCheck, ClipboardList, FileInput, FileText, HandCoins, IndianRupee,
  Landmark, LayoutDashboard, LineChart, MessageSquare, PackagePlus, PackageSearch, Receipt,
  ScrollText, Settings, ShieldCheck, ShoppingCart, Tractor, TrendingUp, Truck, UserCog, Users, Wallet, Wrench,
};

export function AppShell({
  user,
  nav,
  dealerName,
  children,
}: {
  user: { name: string; role: Role };
  nav: NavItem[];
  dealerName: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  const activeHref = nav
    .filter((n) => pathname === n.href || pathname.startsWith(n.href + "/"))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  const groups: { name: string; items: NavItem[] }[] = [];
  for (const item of nav) {
    const g = groups.find((x) => x.name === item.group);
    if (g) g.items.push(item);
    else groups.push({ name: item.group, items: [item] });
  }

  return (
    <div className="min-h-screen lg:flex">
      {open && <div className="fixed inset-0 z-30 bg-stone-900/40 lg:hidden" onClick={() => setOpen(false)} />}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-stone-200 bg-white transition-transform lg:static lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex h-14 items-center justify-between border-b border-stone-100 px-4">
          <Link href="/dashboard" className="flex items-center gap-2 font-semibold text-stone-900" onClick={() => setOpen(false)}>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-sm font-bold text-white">D</span>
            <span className="truncate text-sm">{dealerName}</span>
          </Link>
          <button type="button" className="rounded p-1 text-stone-500 hover:bg-stone-100 lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu">
            <X size={18} />
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-3">
          {groups.map((g) => (
            <div key={g.name} className="mb-4">
              <p className="mb-1 px-2 text-[11px] font-semibold uppercase tracking-wider text-stone-400">{g.name}</p>
              {g.items.map((item) => {
                const Icon = ICONS[item.icon] ?? FileText;
                const active = item.href === activeHref;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm",
                      active ? "bg-brand-50 font-medium text-brand-800" : "text-stone-600 hover:bg-stone-100",
                    )}
                  >
                    <Icon size={16} className={active ? "text-brand-600" : "text-stone-400"} />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-stone-200 bg-white/90 px-4 backdrop-blur">
          <button type="button" className="rounded p-1.5 text-stone-600 hover:bg-stone-100 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu size={20} />
          </button>
          <div className="ml-auto flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium leading-tight text-stone-900">{user.name}</p>
            </div>
            <Badge tone="green">{ROLE_LABELS[user.role]}</Badge>
            <Link href="/account/password" className="text-xs text-stone-500 hover:text-stone-800">
              Change password
            </Link>
            <form action={logout}>
              <button type="submit" className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm text-stone-600 hover:bg-stone-100" aria-label="Sign out">
                <LogOut size={16} />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </form>
          </div>
        </header>
        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
