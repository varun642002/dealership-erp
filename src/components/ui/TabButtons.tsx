"use client";

import { useRef } from "react";
import { cn } from "@/lib/cn";
import { tabClass, TabCount, type TabItem } from "./Tabs";

/** Button-based tabs with roles and arrow-key navigation. Controlled: value + onChange. */
export function TabButtons({
  items,
  value,
  onChange,
  variant = "underline",
  label = "Tabs",
  className,
}: {
  items: (TabItem & { value: string })[];
  value: string;
  onChange: (value: string) => void;
  variant?: "underline" | "pill";
  label?: string;
  className?: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const move = (from: number, dir: 1 | -1) => {
    const next = (from + dir + items.length) % items.length;
    onChange(items[next].value);
    refs.current[next]?.focus();
  };
  return (
    <div role="tablist" aria-label={label} className={cn("flex gap-1 overflow-x-auto", variant === "underline" && "border-b border-line", className)}>
      {items.map((t, i) => {
        const active = t.value === value;
        return (
          <button
            key={t.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(t.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") move(i, 1);
              else if (e.key === "ArrowLeft") move(i, -1);
              else return;
              e.preventDefault();
            }}
            className={tabClass(active, variant)}
          >
            {t.icon}
            {t.label}
            {t.count !== undefined && <TabCount active={active}>{t.count}</TabCount>}
          </button>
        );
      })}
    </div>
  );
}
