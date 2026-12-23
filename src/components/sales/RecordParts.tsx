import Link from "next/link";
import { Check, X } from "lucide-react";
import { Avatar, ProgressBar } from "@/components/ui";
import { cn } from "@/lib/cn";
import { formatINR } from "@/lib/money";

export type TimelineStep = {
  label: string;
  note?: React.ReactNode;
  state: "done" | "current" | "todo" | "skipped" | "failed";
  href?: string;
};

const DOT: Record<TimelineStep["state"], string> = {
  done: "border-brand-600 bg-brand-600 text-white",
  current: "border-brand-600 bg-brand-50 text-brand-700 ring-4 ring-brand-100",
  todo: "border-line-strong bg-surface text-faint",
  skipped: "border-dashed border-line-strong bg-surface-2 text-faint",
  failed: "border-danger bg-danger text-white",
};

/** Horizontal document status trail (quotation > order > invoice > paid > delivered). Scrolls sideways on narrow screens. */
export function DocTimeline({ steps, label = "Document progress" }: { steps: TimelineStep[]; label?: string }) {
  return (
    <ol aria-label={label} className="flex overflow-x-auto pb-1">
      {steps.map((s, i) => {
        const body = (
          <>
            <span className={cn("relative z-10 flex size-7 items-center justify-center rounded-full border-2 text-[11px] font-semibold", DOT[s.state])}>
              {s.state === "done" ? <Check size={14} strokeWidth={3} /> : s.state === "failed" ? <X size={14} strokeWidth={3} /> : i + 1}
            </span>
            <span className={cn("mt-2 text-body font-medium", s.state === "todo" || s.state === "skipped" ? "text-muted" : "text-ink")}>{s.label}</span>
            {s.note && <span className="mt-0.5 text-label text-muted">{s.note}</span>}
          </>
        );
        return (
          <li key={s.label} className="relative flex min-w-[116px] flex-1 flex-col items-center px-1 text-center" aria-current={s.state === "current" ? "step" : undefined}>
            {i > 0 && (
              <span
                aria-hidden
                className={cn("absolute right-1/2 top-3.5 h-0.5 w-full -translate-y-1/2", steps[i - 1].state === "done" && (s.state === "done" || s.state === "current") ? "bg-brand-600" : "bg-line")}
              />
            )}
            {s.href ? (
              <Link href={s.href} className="relative flex flex-col items-center rounded-lg hover:opacity-80">
                {body}
              </Link>
            ) : (
              <div className="relative flex flex-col items-center">{body}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** Paid vs total mini bar for invoice rows. */
export function PaidBar({ paid, total, status }: { paid: number; total: number; status: string }) {
  if (status === "cancelled") return <span className="text-faint">&mdash;</span>;
  const pct = total > 0 ? Math.round((paid / total) * 100) : 0;
  const tone = status === "paid" ? "success" : status === "partial" ? "info" : "warning";
  return (
    <div className="ml-auto w-28 text-right">
      <p className="text-label text-muted tabular-nums">
        {formatINR(paid)} <span className="text-faint">({pct}%)</span>
      </p>
      <ProgressBar value={paid} max={total} tone={tone} size="sm" className="mt-1" label={`${pct}% paid`} />
    </div>
  );
}

/** Record header: avatar, name, a line of context and key facts on the right. */
export function PartyHeader({
  name,
  sub,
  facts,
  href,
}: {
  name: string;
  sub?: React.ReactNode;
  facts: { label: string; value: React.ReactNode; tone?: "danger" | "success" }[];
  href?: string;
}) {
  const title = href ? (
    <Link href={href} className="hover:text-brand-700 hover:underline">
      {name}
    </Link>
  ) : (
    name
  );
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
      <div className="flex min-w-0 items-center gap-3">
        <Avatar name={name} size="lg" />
        <div className="min-w-0">
          <p className="truncate text-section text-ink">{title}</p>
          {sub && <p className="text-small text-muted">{sub}</p>}
        </div>
      </div>
      <dl className="flex flex-wrap gap-x-8 gap-y-3">
        {facts.map((f) => (
          <div key={f.label}>
            <dt className="text-label text-muted">{f.label}</dt>
            <dd className={cn("mt-0.5 text-body font-semibold tabular-nums", f.tone === "danger" ? "text-danger-ink" : f.tone === "success" ? "text-success-ink" : "text-ink")}>
              {f.value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Labelled native date input for filter bars. */
export function DateFilter({ name, label, defaultValue }: { name: string; label: string; defaultValue?: string }) {
  return (
    <label className="flex items-center gap-1.5 text-small text-muted">
      {label}
      <input
        type="date"
        name={name}
        defaultValue={defaultValue}
        aria-label={`${label} date`}
        className="h-[38px] rounded-lg border border-line-strong bg-surface px-2.5 text-body text-ink shadow-xs transition-[border-color,box-shadow] hover:border-stone-400 focus:border-brand-500 focus:outline-none focus:ring-[3px] focus:ring-brand-500/20"
      />
    </label>
  );
}
