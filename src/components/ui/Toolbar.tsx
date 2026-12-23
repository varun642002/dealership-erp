import Link from "next/link";
import { Search } from "lucide-react";
import type { InputHTMLAttributes, SelectHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { Input } from "./Input";
import { Select } from "./Select";

/** Horizontal wrapping row for filters/actions above a table. */
export function Toolbar({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("flex flex-wrap items-center gap-2.5", className)}>{children}</div>;
}

/**
 * GET filter form row: <FilterBar> <SearchInput name="q"/> <FilterSelect name="category">..</FilterSelect> <ResultCount/> </FilterBar>.
 * Renders a <form method="get"> so filters stay in the URL (server components read searchParams).
 */
export function FilterBar({ children, className, action }: { children: React.ReactNode; className?: string; action?: string }) {
  return (
    <form method="get" action={action} role="search" className={cn("flex flex-wrap items-center gap-2.5", className)}>
      {children}
    </form>
  );
}

export function SearchInput({ className, placeholder = "Search...", ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "prefix">) {
  return (
    <Input
      type="search"
      aria-label={props["aria-label"] ?? "Search"}
      placeholder={placeholder}
      leadingIcon={<Search size={16} />}
      className={cn("min-w-52 max-w-sm flex-1", className)}
      {...props}
    />
  );
}

/** Compact select for filter bars. Always give it an aria-label. */
export function FilterSelect({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <Select className={cn("w-auto min-w-36 max-w-56", className)} {...props} />;
}

/** Link pill for quick filters (all / low / critical ...). */
export function FilterChip({ href, active, children, count }: { href: string; active?: boolean; children: React.ReactNode; count?: number | string }) {
  return (
    <Link
      href={href}
      aria-current={active ? "true" : undefined}
      className={cn(
        "inline-flex h-8 shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition-colors duration-150",
        active ? "border-brand-600 bg-brand-600 text-white" : "border-line-strong bg-surface text-stone-700 hover:border-stone-400 hover:bg-stone-50",
      )}
    >
      {children}
      {count !== undefined && <span className={cn("tabular-nums", active ? "text-white/80" : "text-faint")}>{count}</span>}
    </Link>
  );
}

export function ResultCount({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("ml-auto text-small text-muted tabular-nums", className)}>{children}</span>;
}
