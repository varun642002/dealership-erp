import { Badge, DescriptionList, EmptyState as KitEmptyState, StatusBadge } from "@/components/ui";
import { FARMER_TYPE_LABELS, type FarmerType } from "@/lib/crm/constants";

export function EnquiryStatusBadge({ status }: { status: string }) {
  return <StatusBadge status={status} />;
}

export function FarmerTypeBadge({ type }: { type: string | null }) {
  if (!type) return <span className="text-faint">&mdash;</span>;
  return <Badge tone="earth">{FARMER_TYPE_LABELS[type as FarmerType] ?? type}</Badge>;
}

export function DefList({ items, columns = 2 }: { items: [string, React.ReactNode][]; columns?: 1 | 2 | 3 | 4 }) {
  return <DescriptionList columns={columns} items={items.map(([label, value]) => ({ label, value }))} />;
}

export function EmptyState({
  title,
  hint,
  action,
  icon,
  compact = true,
}: {
  title: string;
  hint?: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
  compact?: boolean;
}) {
  return <KitEmptyState compact={compact} icon={icon} title={title} description={hint} action={action} />;
}

/** Build a query string from defined, non-empty values. */
export function qs(params: Record<string, string | number | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") sp.set(k, String(v));
  const s = sp.toString();
  return s ? `?${s}` : "";
}

export function first(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

/** "tel:" href that keeps only dialable characters. */
export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

/** Whole days from `from` to `to` (both YYYY-MM-DD). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}
