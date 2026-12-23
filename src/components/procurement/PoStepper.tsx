import { Check, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/dates";

const STEPS = [
  { key: "draft", label: "Draft" },
  { key: "ordered", label: "Ordered" },
  { key: "received", label: "Received" },
] as const;

/** Purchase order progress: draft, ordered, received. A cancelled order shows a single stopped state. */
export function PoStepper({ status, date, expectedDate }: { status: string; date: string; expectedDate: string | null }) {
  if (status === "cancelled") {
    return (
      <div className="flex items-center gap-3 rounded-lg bg-danger-soft px-3.5 py-3 text-danger-ink">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-danger text-white">
          <X size={14} strokeWidth={2.5} />
        </span>
        <div>
          <p className="text-body font-medium">Cancelled</p>
          <p className="text-small opacity-90">This order was cancelled and will not be received.</p>
        </div>
      </div>
    );
  }
  const current = Math.max(0, STEPS.findIndex((s) => s.key === status));
  const hint = (i: number) => {
    if (i === 0) return `Created ${formatDate(date)}`;
    if (i === 1) return status === "ordered" && expectedDate ? `Expected ${formatDate(expectedDate)}` : i < current ? "Sent to supplier" : "Awaiting order";
    return i <= current ? "Goods in stock" : "Awaiting goods";
  };
  return (
    <ol aria-label="Order progress" className="space-y-0">
      {STEPS.map((s, i) => {
        const done = i < current || (i === current && status === "received");
        const active = i === current && !done;
        return (
          <li key={s.key} className="relative flex gap-3 pb-5 last:pb-0" aria-current={active ? "step" : undefined}>
            {i < STEPS.length - 1 && <span aria-hidden className={cn("absolute left-[13px] top-7 h-[calc(100%-1.75rem)] w-0.5 rounded-full", i < current ? "bg-brand-500" : "bg-line")} />}
            <span
              className={cn(
                "relative flex size-7 shrink-0 items-center justify-center rounded-full text-label font-semibold",
                done && "bg-brand-600 text-white",
                active && "bg-brand-50 text-brand-700 ring-2 ring-brand-500",
                !done && !active && "bg-stone-100 text-faint",
              )}
            >
              {done ? <Check size={14} strokeWidth={2.75} /> : i + 1}
            </span>
            <div className="min-w-0 pt-0.5">
              <p className={cn("text-body font-medium", done || active ? "text-ink" : "text-muted")}>{s.label}</p>
              <p className="text-small text-muted">{hint(i)}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
