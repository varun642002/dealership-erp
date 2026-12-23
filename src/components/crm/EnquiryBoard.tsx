import Link from "next/link";
import { CalendarClock, IndianRupee, Package, User } from "lucide-react";
import { Avatar, Badge, EmptyState } from "@/components/ui";
import { compactINR } from "@/lib/dashboard/format";
import { ENQUIRY_STATUSES, ENQUIRY_STATUS_LABELS, sourceLabel } from "@/lib/crm/constants";
import type { EnquiryRow } from "@/lib/crm";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/dates";
import { formatINR } from "@/lib/money";

const COLUMN_TONE: Record<(typeof ENQUIRY_STATUSES)[number], string> = {
  new: "bg-info",
  contacted: "bg-warning",
  quoted: "bg-earth",
  won: "bg-success",
  lost: "bg-danger",
};

/** Kanban-style pipeline built from an already loaded enquiry list. Cards link to the enquiry. */
export function EnquiryBoard({ rows, today }: { rows: EnquiryRow[]; today: string }) {
  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-line bg-surface shadow-sm">
        <EmptyState title="No enquiries to show" description="Nothing matches these filters. Clear them to see the whole pipeline." />
      </div>
    );
  }
  return (
    <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-3 xl:grid xl:grid-cols-5 xl:overflow-visible">
      {ENQUIRY_STATUSES.map((s) => {
        const col = rows.filter((r) => r.status === s);
        const value = col.reduce((n, r) => n + (r.budget ?? 0), 0);
        return (
          <section key={s} aria-label={`${ENQUIRY_STATUS_LABELS[s]} enquiries`} className="flex w-72 shrink-0 flex-col rounded-xl border border-line bg-surface-2 xl:w-auto">
            <header className="flex items-center justify-between gap-2 border-b border-line-soft px-3 py-2.5">
              <div className="flex items-center gap-2">
                <span aria-hidden className={cn("size-2 rounded-full", COLUMN_TONE[s])} />
                <h2 className="text-body font-semibold text-ink">{ENQUIRY_STATUS_LABELS[s]}</h2>
                <span className="rounded-full bg-surface px-1.5 text-[11px] leading-[18px] text-muted tabular-nums ring-1 ring-line">{col.length}</span>
              </div>
              {value > 0 && <span className="shrink-0 text-label text-muted tabular-nums">{compactINR(value)}</span>}
            </header>
            <ul className="flex flex-col gap-2 p-2">
              {col.length === 0 && <li className="rounded-lg border border-dashed border-line-strong px-3 py-6 text-center text-small text-faint">No enquiries</li>}
              {col.map((e) => {
                const open = e.status !== "won" && e.status !== "lost";
                const overdue = open && !!e.next_followup && e.next_followup < today;
                return (
                  <li key={e.id}>
                    <Link
                      href={`/enquiries/${e.id}`}
                      className="block rounded-lg border border-line bg-surface p-3 shadow-xs transition-[box-shadow,border-color] duration-150 hover:border-line-strong hover:shadow-md focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand-500/35"
                    >
                      <div className="flex items-center gap-2">
                        <Avatar name={e.customer_name} size="xs" />
                        <span className="min-w-0 flex-1 truncate text-body font-medium text-ink">{e.customer_name}</span>
                      </div>
                      <p className="mt-2 flex items-center gap-1.5 text-small text-stone-700">
                        <Package size={13} className="shrink-0 text-faint" aria-hidden />
                        <span className="truncate">{e.product_name ?? "Product not decided"}</span>
                      </p>
                      <div className="mt-1.5 flex items-center justify-between gap-2 text-small">
                        <span className="flex items-center gap-1.5 text-stone-700 tabular-nums">
                          <IndianRupee size={13} className="shrink-0 text-faint" aria-hidden />
                          {e.budget !== null ? formatINR(e.budget) : <span className="text-faint">No budget</span>}
                        </span>
                        {e.source && <span className="truncate text-muted">{sourceLabel(e.source)}</span>}
                      </div>
                      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-line-soft pt-2 text-small">
                        <span className="flex min-w-0 items-center gap-1.5 text-muted">
                          <User size={13} className="shrink-0" aria-hidden />
                          <span className="truncate" title={e.assigned_name ?? undefined}>{(e.assigned_name ?? "Unassigned").split(" ")[0]}</span>
                        </span>
                        {open && e.next_followup ? (
                          <Badge tone={overdue ? "danger" : e.next_followup === today ? "warning" : "neutral"} size="sm" dot={false}>
                            <CalendarClock size={11} aria-hidden /> {formatDate(e.next_followup)}
                          </Badge>
                        ) : open ? (
                          <span className="shrink-0 whitespace-nowrap text-faint">No follow-up</span>
                        ) : (
                          <span className="shrink-0 whitespace-nowrap text-faint">{formatDate(e.created_at)}</span>
                        )}
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
