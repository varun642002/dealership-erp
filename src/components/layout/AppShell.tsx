"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import type { NavItem, Role } from "@/lib/permissions";
import { CommandPalette } from "./CommandPalette";
import { crumbsFor, createLinksFor } from "./nav";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

export const SIDEBAR_COOKIE = "erp-sidebar";

export function AppShell({
  user,
  nav,
  dealerName,
  defaultCollapsed = false,
  children,
}: {
  user: { name: string; role: Role };
  nav: NavItem[];
  dealerName: string;
  /** read from the cookie on the server so the first paint already has the right width */
  defaultCollapsed?: boolean;
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const pathname = usePathname();

  const creates = useMemo(() => (nav.length ? createLinksFor(user.role) : []), [nav.length, user.role]);
  const crumbs = useMemo(() => crumbsFor(pathname, nav), [pathname, nav]);
  const hasNav = nav.length > 0;

  useEffect(() => {
    if (!hasNav) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [hasNav]);

  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "collapsed" : "expanded"}; path=/; max-age=31536000; samesite=lax`;
  };

  return (
    <div data-shell-body className="min-h-screen lg:flex">
      <Sidebar
        user={user}
        nav={nav}
        dealerName={dealerName}
        pathname={pathname}
        collapsed={collapsed}
        onToggleCollapsed={toggleCollapsed}
        mobileOpen={mobileOpen}
        onNavigate={() => setMobileOpen(false)}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          user={user}
          crumbs={crumbs}
          creates={creates}
          showSearch={hasNav}
          onOpenMenu={() => setMobileOpen(true)}
          onOpenSearch={() => setPaletteOpen(true)}
        />
        <main id="main-content" tabIndex={-1} className="page-enter mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 outline-none sm:px-8 sm:py-8">
          {children}
        </main>
      </div>
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} nav={nav} creates={creates} />
    </div>
  );
}
