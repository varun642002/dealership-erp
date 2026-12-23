import Link from "next/link";
import { cn } from "@/lib/cn";
import { can, type Perm, type Role } from "@/lib/permissions";

const TABS: { id: string; label: string; href: string; perm: Perm }[] = [
  { id: "stock", label: "Stock register", href: "/inventory/stock", perm: "catalog.view" },
  { id: "low-stock", label: "Low stock", href: "/inventory/low-stock", perm: "catalog.view" },
  { id: "adjustments", label: "Adjustments", href: "/inventory/adjustments", perm: "stock.adjust" },
  { id: "transfers", label: "Transfers", href: "/inventory/transfers", perm: "catalog.view" },
  { id: "returns", label: "Sales returns", href: "/inventory/returns", perm: "sales.view" },
];

export function InventoryTabs({ role, active }: { role: Role; active: string }) {
  return (
    <nav aria-label="Inventory sections" className="mb-5 flex gap-1 overflow-x-auto border-b border-stone-200">
      {TABS.filter((t) => can(role, t.perm)).map((t) => (
        <Link
          key={t.id}
          href={t.href}
          aria-current={t.id === active ? "page" : undefined}
          className={cn(
            "whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors",
            t.id === active ? "border-brand-600 text-brand-700" : "border-transparent text-stone-500 hover:text-stone-800",
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
