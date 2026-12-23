import { Badge } from "@/components/ui";
import {
  ENQUIRY_STATUS_LABELS,
  ENQUIRY_STATUS_TONES,
  FARMER_TYPE_LABELS,
  isEnquiryStatus,
  type FarmerType,
} from "@/lib/crm/constants";

export function EnquiryStatusBadge({ status }: { status: string }) {
  if (!isEnquiryStatus(status)) return <Badge>{status}</Badge>;
  return <Badge tone={ENQUIRY_STATUS_TONES[status]}>{ENQUIRY_STATUS_LABELS[status]}</Badge>;
}

export function FarmerTypeBadge({ type }: { type: string | null }) {
  if (!type) return <span className="text-stone-400">-</span>;
  return <Badge tone="earth">{FARMER_TYPE_LABELS[type as FarmerType] ?? type}</Badge>;
}

export function DefList({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
      {items.map(([k, v]) => (
        <div key={k}>
          <dt className="text-xs font-medium uppercase tracking-wide text-stone-500">{k}</dt>
          <dd className="mt-0.5 text-sm text-stone-900">{v || <span className="text-stone-400">-</span>}</dd>
        </div>
      ))}
    </dl>
  );
}

export function EmptyState({ title, hint, action }: { title: string; hint?: string; action?: React.ReactNode }) {
  return (
    <div className="px-4 py-10 text-center">
      <p className="text-sm font-medium text-stone-700">{title}</p>
      {hint && <p className="mt-1 text-sm text-stone-500">{hint}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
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
