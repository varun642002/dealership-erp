import Link from "next/link";
import { cn } from "@/lib/cn";

export type TabItem = {
  label: React.ReactNode;
  /** link-based tab */
  href?: string;
  /** button-based tab / active matching */
  value?: string;
  count?: number | string;
  icon?: React.ReactNode;
};

export const tabClass = (active: boolean, variant: "underline" | "pill") =>
  cn(
    "relative inline-flex items-center gap-1.5 whitespace-nowrap text-body font-medium transition-colors duration-150 focus-visible:rounded-md",
    variant === "underline"
      ? cn("-mb-px border-b-2 px-3 py-2.5", active ? "border-brand-600 text-brand-700" : "border-transparent text-muted hover:border-stone-300 hover:text-ink")
      : cn("rounded-lg px-3 py-1.5", active ? "bg-brand-600 text-white shadow-sm" : "text-stone-600 hover:bg-stone-100 hover:text-ink"),
  );

export function TabCount({ children, active }: { children: React.ReactNode; active: boolean }) {
  return (
    <span className={cn("rounded-full px-1.5 text-[11px] leading-[18px] tabular-nums", active ? "bg-brand-100 text-brand-800" : "bg-stone-100 text-stone-600")}>
      {children}
    </span>
  );
}

/**
 * Link-based tabs (server-safe). Mark the active one with `active` (matches item.value, or item.href when no value).
 * For client-side tabs that switch panels, use <TabButtons/>.
 */
export function Tabs({
  items,
  active,
  variant = "underline",
  label = "Sections",
  className,
}: {
  items: TabItem[];
  active?: string | null;
  variant?: "underline" | "pill";
  label?: string;
  className?: string;
}) {
  return (
    <nav
      aria-label={label}
      className={cn("flex gap-1 overflow-x-auto", variant === "underline" && "border-b border-line", className)}
    >
      {items.map((t, i) => {
        const key = t.value ?? t.href ?? String(i);
        const isActive = active !== undefined && active !== null && (t.value ?? t.href) === active;
        const inner = (
          <>
            {t.icon}
            {t.label}
            {t.count !== undefined && <TabCount active={isActive}>{t.count}</TabCount>}
          </>
        );
        return t.href ? (
          <Link key={key} href={t.href} aria-current={isActive ? "page" : undefined} className={tabClass(isActive, variant)}>
            {inner}
          </Link>
        ) : (
          <span key={key} className={tabClass(isActive, variant)}>
            {inner}
          </span>
        );
      })}
    </nav>
  );
}
