import { Badge } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import { STATUS_LABELS, STATUS_TONES, TYPE_LABELS, type JobStatus, type JobType } from "@/lib/service/constants";

export function JobStatusBadge({ status }: { status: JobStatus }) {
  return <Badge tone={STATUS_TONES[status]}>{STATUS_LABELS[status]}</Badge>;
}

export function JobTypeBadge({ type }: { type: JobType }) {
  if (type === "warranty") return <Badge tone="green">{TYPE_LABELS.warranty}</Badge>;
  if (type === "free_service") return <Badge tone="blue">{TYPE_LABELS.free_service}</Badge>;
  return <Badge tone="gray">{TYPE_LABELS.paid}</Badge>;
}

export function WarrantyBadge({ end }: { end: string }) {
  return <Badge tone="green">Under warranty till {formatDate(end)}</Badge>;
}
