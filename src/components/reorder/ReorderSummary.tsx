import Link from "next/link";
import { AlertOctagon, CheckCircle2, Clock, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { toneSoft } from "@/components/ui";

type Status = "critical" | "reorder_soon" | "sufficient";

const CARDS: { status: Status; label: string; hint: string; icon: React.ReactNode; tone: "danger" | "warning" | "success"; active: string; value: string }[] = [
  { status: "critical", label: "Critical", hint: "Below safety stock or lead-time demand", icon: <AlertOctagon />, tone: "danger", active: "border-danger/60 ring-2 ring-danger/20", value: "text-danger-ink" },
  { status: "reorder_soon", label: "Reorder soon", hint: "Below target stock", icon: <Clock />, tone: "warning", active: "border-warning/70 ring-2 ring-warning/25", value: "text-warning-ink" },
  { status: "sufficient", label: "Sufficient", hint: "Stock and open orders cover demand", icon: <CheckCircle2 />, tone: "success", active: "border-success/60 ring-2 ring-success/20", value: "text-success-ink" },
];

/** Traffic-light counts. Each card is a link that filters the table by that status; the active one clears it. */
export function ReorderSummary({ counts, active, params }: { counts: Record<Status, number>; active?: string; params: { category?: string; q?: string } }) {
  const href = (status: Status) => {
    const sp = new URLSearchParams();
    if (active !== status) sp.set("status", status);
    if (params.category) sp.set("category", params.category);
    if (params.q) sp.set("q", params.q);
    const qs = sp.toString();
    return qs ? `/reorder?${qs}` : "/reorder";
  };
  return (
    <div className="mb-5 grid gap-3 sm:grid-cols-3" role="group" aria-label="Filter by stock status">
      {CARDS.map((c) => {
        const on = active === c.status;
        return (
          <Link
            key={c.status}
            href={href(c.status)}
            prefetch={false}
            aria-current={on ? "true" : undefined}
            title={on ? "Show all statuses" : `Show only ${c.label.toLowerCase()} products`}
            className={cn(
              "flex items-start gap-3.5 rounded-xl border bg-surface p-4 shadow-sm transition-[box-shadow,transform,border-color] duration-200 hover:-translate-y-px hover:shadow-md",
              on ? c.active : "border-line hover:border-line-strong",
            )}
          >
            <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl [&_svg]:size-5", toneSoft[c.tone])}>{c.icon}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-small font-medium text-muted">{c.label}</span>
              <span className={cn("block text-kpi tnum", c.value)}>{counts[c.status]}</span>
              <span className="mt-0.5 block text-small text-muted">{c.hint}</span>
            </span>
            {on && (
              <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2 py-0.5 text-label text-stone-700">
                Filtered <X size={12} aria-hidden />
              </span>
            )}
          </Link>
        );
      })}
    </div>
  );
}
