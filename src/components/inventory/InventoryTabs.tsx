import { Tabs } from "@/components/ui";
import { can, type Perm, type Role } from "@/lib/permissions";

const TABS: { id: string; label: string; href: string; perm: Perm }[] = [
  { id: "stock", label: "Stock register", href: "/inventory/stock", perm: "catalog.view" },
  { id: "low-stock", label: "Low stock", href: "/inventory/low-stock", perm: "catalog.view" },
  { id: "adjustments", label: "Adjustments", href: "/inventory/adjustments", perm: "stock.adjust" },
  { id: "transfers", label: "Transfers", href: "/inventory/transfers", perm: "catalog.view" },
  { id: "returns", label: "Sales returns", href: "/inventory/returns", perm: "sales.view" },
];

/** Pass as the `tabs` prop of PageHeader. */
export function InventoryTabs({ role, active }: { role: Role; active: string }) {
  return <Tabs label="Inventory sections" active={active} items={TABS.filter((t) => can(role, t.perm)).map((t) => ({ label: t.label, href: t.href, value: t.id }))} />;
}
