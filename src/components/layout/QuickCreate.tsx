"use client";

import Link from "next/link";
import { ChevronDown, Plus } from "lucide-react";
import { buttonClass } from "@/components/ui";
import { type CreateLink } from "./nav";
import { NavIcon } from "./nav";
import { Popover } from "./Popover";

export function QuickCreate({ links }: { links: CreateLink[] }) {
  if (links.length === 0) return null;
  return (
    <Popover
      label="Create new"
      buttonClassName={buttonClass("primary", "sm", "!h-9 gap-1.5 pl-3 pr-2.5")}
      button={
        <>
          <Plus size={16} strokeWidth={2.25} />
          <span className="hidden sm:inline">Create</span>
          <ChevronDown size={14} className="hidden opacity-80 sm:block" />
        </>
      }
      panelClassName="w-72"
    >
      {(close) => (
        <>
          <p className="px-2.5 pb-1 pt-1.5 text-label text-faint">Create new</p>
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              role="menuitem"
              onClick={close}
              className="flex items-center gap-3 rounded-lg px-2.5 py-2 outline-none transition-colors hover:bg-stone-100 focus-visible:bg-stone-100"
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-brand-50 text-brand-700">
                <NavIcon name={l.icon} size={16} />
              </span>
              <span className="min-w-0">
                <span className="block text-body font-medium leading-tight text-ink">{l.label}</span>
                <span className="block truncate text-label text-muted">{l.hint}</span>
              </span>
            </Link>
          ))}
        </>
      )}
    </Popover>
  );
}
