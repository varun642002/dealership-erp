import { Badge, type Tone } from "./Badge";

/**
 * One mapping for every status string used in the app (invoice, quotation, order, delivery, enquiry, job,
 * purchase order, stock, reorder, generic). Keys are lowercase; unknown statuses fall back to neutral.
 */
const TONES: Record<string, Tone> = {
  // invoice / payment
  unpaid: "warning",
  partial: "info",
  paid: "success",
  cancelled: "danger",
  canceled: "danger",
  // quotation
  draft: "neutral",
  sent: "info",
  accepted: "success",
  rejected: "danger",
  expired: "warning",
  converted: "earth",
  // sales order
  confirmed: "info",
  invoiced: "success",
  // delivery
  pending: "warning",
  scheduled: "info",
  delivered: "success",
  // enquiry
  new: "info",
  contacted: "warning",
  quoted: "earth",
  won: "success",
  lost: "danger",
  // job card
  received: "success",
  inspection: "info",
  in_progress: "warning",
  waiting_parts: "danger",
  completed: "success",
  // purchase order
  ordered: "info",
  // stock / reorder
  ok: "success",
  low: "warning",
  critical: "danger",
  sufficient: "success",
  reorder_soon: "warning",
  green: "success",
  amber: "warning",
  red: "danger",
  // generic
  active: "success",
  inactive: "neutral",
  open: "info",
  closed: "neutral",
  overdue: "danger",
  due: "warning",
  approved: "success",
};

const LABELS: Record<string, string> = {
  waiting_parts: "Waiting for parts",
  in_progress: "In progress",
  reorder_soon: "Reorder soon",
  ok: "In stock",
  low: "Low",
  green: "Sufficient",
  amber: "Reorder soon",
  red: "Critical",
};

/** A few words mean different things per module; pass `scope` to pick the module's tone. */
export type StatusScope = "job";
const SCOPED: Record<StatusScope, Record<string, Tone>> = {
  job: { received: "neutral", delivered: "earth" },
};

/** Tone for a status string. Unknown statuses are neutral. */
export function statusTone(status: string | null | undefined, scope?: StatusScope): Tone {
  if (!status) return "neutral";
  const key = status.trim().toLowerCase().replace(/[\s-]+/g, "_");
  return (scope && SCOPED[scope][key]) || TONES[key] || "neutral";
}

export function statusLabel(status: string): string {
  const key = status.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (LABELS[key]) return LABELS[key];
  const text = key.replace(/_/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function StatusBadge({
  status,
  label,
  tone,
  scope,
  className,
}: {
  status: string;
  label?: string;
  tone?: Tone;
  scope?: StatusScope;
  className?: string;
}) {
  return (
    <Badge tone={tone ?? statusTone(status, scope)} className={className}>
      {label ?? statusLabel(status)}
    </Badge>
  );
}
