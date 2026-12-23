import { StatusBadge } from "@/components/ui";

export function QuotationBadge({ status, validUntil }: { status: string; validUntil?: string | null }) {
  const today = new Date().toISOString().slice(0, 10);
  const shown = (status === "draft" || status === "sent") && validUntil && validUntil < today ? "expired" : status;
  return <StatusBadge status={shown} />;
}

export function OrderBadge({ status }: { status: string }) {
  return <StatusBadge status={status} />;
}

export function InvoiceBadge({ status }: { status: string }) {
  return <StatusBadge status={status} />;
}

export function DeliveryBadge({ status }: { status: string }) {
  return <StatusBadge status={status} />;
}

const MODE_LABEL: Record<string, string> = { cash: "Cash", upi: "UPI", bank: "Bank transfer", cheque: "Cheque", finance: "Finance" };
export function modeLabel(mode: string) {
  return MODE_LABEL[mode] ?? mode;
}
