"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CornerDownLeft, Plus, Search } from "lucide-react";
import { Kbd } from "@/components/ui";
import { useDialog } from "@/components/ui/useDialog";
import { cn } from "@/lib/cn";
import type { NavItem } from "@/lib/permissions";
import { groupLabel, NavIcon, type CreateLink } from "./nav";

type Entry = { key: string; label: string; href: string; icon: string; section: string; create: boolean };

function matches(entry: Entry, words: string[]): boolean {
  const hay = `${entry.label} ${entry.section} ${entry.create ? "create new add" : ""}`.toLowerCase();
  return words.every((t) => hay.includes(t));
}

function Palette({ nav, creates, onClose }: { nav: NavItem[]; creates: CreateLink[]; onClose: () => void }) {
  const router = useRouter();
  const panel = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  useDialog(true, onClose, panel);

  const all = useMemo<Entry[]>(
    () => [
      ...creates.map((c) => ({ key: `c:${c.href}`, label: `New ${c.label.toLowerCase()}`, href: c.href, icon: c.icon, section: "Create", create: true })),
      ...nav.map((n) => ({ key: `n:${n.href}`, label: n.label, href: n.href, icon: n.icon, section: groupLabel(n.group), create: false })),
    ],
    [nav, creates],
  );
  const results = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const found = words.length ? all.filter((e) => matches(e, words)) : all;
    return found.slice(0, 50);
  }, [all, query]);
  const active = Math.min(cursor, Math.max(0, results.length - 1));

  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active, results]);

  const go = (e: Entry | undefined) => {
    if (!e) return;
    onClose();
    router.push(e.href);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const n = Math.max(1, results.length);
    if (e.key === "ArrowDown") setCursor((active + 1) % n);
    else if (e.key === "ArrowUp") setCursor((active - 1 + n) % n);
    else if (e.key === "Home") setCursor(0);
    else if (e.key === "End") setCursor(n - 1);
    else if (e.key === "Enter") go(results[active]);
    else if (e.key !== "Tab") return;
    e.preventDefault();
  };

  let lastSection = "";
  return (
    <div className="fixed inset-0 z-[60] flex animate-fade-in items-start justify-center bg-ink-900/45 px-4 pt-[12vh] backdrop-blur-[2px]" onMouseDown={onClose}>
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label="Search and jump to"
        className="w-full max-w-xl animate-pop-in overflow-hidden rounded-2xl border border-line bg-surface shadow-xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-line-soft px-4">
          <Search size={18} className="shrink-0 text-faint" aria-hidden />
          <input
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-list"
            aria-activedescendant={results[active] ? `palette-opt-${active}` : undefined}
            aria-label="Search pages and actions"
            aria-autocomplete="list"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setCursor(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="Search pages, or type 'new' to create..."
            className="h-14 min-w-0 flex-1 bg-transparent text-[15px] text-ink placeholder:text-stone-400 focus:outline-none"
          />
          <Kbd>Esc</Kbd>
        </div>
        <ul id="palette-list" ref={list} role="listbox" aria-label="Results" className="max-h-[52vh] overflow-y-auto p-2">
          {results.length === 0 && <li className="px-3 py-10 text-center text-body text-muted">No pages match &ldquo;{query}&rdquo;.</li>}
          {results.map((r, i) => {
            const header = r.section !== lastSection;
            lastSection = r.section;
            return (
              <li key={r.key} role="presentation">
                {header && <p className="px-3 pb-1 pt-2.5 text-label text-faint">{r.section}</p>}
                <div
                  id={`palette-opt-${i}`}
                  data-index={i}
                  role="option"
                  aria-selected={i === active}
                  onMouseMove={() => i !== active && setCursor(i)}
                  onClick={() => go(r)}
                  className={cn("flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-body", i === active ? "bg-brand-50 text-brand-900" : "text-stone-700")}
                >
                  <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-lg", i === active ? "bg-brand-100 text-brand-700" : "bg-stone-100 text-stone-500")}>
                    {r.create ? <Plus size={15} strokeWidth={2} /> : <NavIcon name={r.icon} size={15} />}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-medium">{r.label}</span>
                  {i === active && <CornerDownLeft size={14} className="shrink-0 text-brand-600" aria-hidden />}
                </div>
              </li>
            );
          })}
        </ul>
        <div className="flex items-center gap-4 border-t border-line-soft bg-surface-2 px-4 py-2 text-label text-muted">
          <span className="flex items-center gap-1.5">
            <Kbd>&uarr;</Kbd>
            <Kbd>&darr;</Kbd> navigate
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd>&crarr;</Kbd> open
          </span>
        </div>
      </div>
    </div>
  );
}

export function CommandPalette({ open, onClose, nav, creates }: { open: boolean; onClose: () => void; nav: NavItem[]; creates: CreateLink[] }) {
  if (!open) return null;
  return <Palette nav={nav} creates={creates} onClose={onClose} />;
}
