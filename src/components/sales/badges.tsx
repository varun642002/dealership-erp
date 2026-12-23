import { Badge, type Tone } from "@/components/ui";

const QUOTATION: Record<string, Tone> = { draft: "gray", sent: "blue", accepted: "green", rejected: "red", expired: "amber", converted: "earth" };
const ORDER: Record<string, Tone> = { draft: "gray", confirmed: "blue", invoiced: "green", cancelled: "red" };
const INVOICE: Record<string, Tone> = { unpaid: "amber", partial: "blue", paid: "green", cancelled: "red" };
const DELIVERY: Record<string, Tone> = { pending: "amber", scheduled: "blue", delivered: "green" };

function label(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function QuotationBadge({ status, validUntil }: { status: string; validUntil?: string | null }) {
  const today = new Date().toISOString().slice(0, 10);
  const shown = (status === "draft" || status === "sent") && validUntil && validUntil < today ? "expired" : status;
  return <Badge tone={QUOTATION[shown] ?? "gray"}>{label(shown)}</Badge>;
}

export function OrderBadge({ status }: { status: string }) {
  return <Badge tone={ORDER[status] ?? "gray"}>{label(status)}</Badge>;
}

export function InvoiceBadge({ status }: { status: string }) {
  return <Badge tone={INVOICE[status] ?? "gray"}>{label(status)}</Badge>;
}

export function DeliveryBadge({ status }: { status: string }) {
  return <Badge tone={DELIVERY[status] ?? "gray"}>{label(status)}</Badge>;
}

const MODE_LABEL: Record<string, string> = { cash: "Cash", upi: "UPI", bank: "Bank transfer", cheque: "Cheque", finance: "Finance" };
export function modeLabel(mode: string) {
  return MODE_LABEL[mode] ?? mode;
}
