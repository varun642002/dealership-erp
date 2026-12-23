import Link from "next/link";
import { Download } from "lucide-react";
import { Badge, Button, buttonClass, Card, EmptyState, FormField, Input, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { cn } from "@/lib/cn";
import { monthStartBack, rangeQuery, type DateRange } from "@/lib/dashboard/range";
import { addDays, formatDate, todayISO } from "@/lib/dates";
import { PrintButton } from "./PrintButton";

/** Header actions shared by every report: print and CSV export (the export link keeps the selected range). */
export function ReportActions({ exportHref }: { exportHref: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2 print:hidden">
      <PrintButton />
      <a href={exportHref} className={buttonClass("secondary")}>
        <Download size={16} /> Export CSV
      </a>
    </div>
  );
}

function presets(today: string): { label: string; range: DateRange }[] {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7));
  const fyStart = `${m >= 4 ? y : y - 1}-04-01`;
  return [
    { label: "Last 30 days", range: { from: addDays(today, -29), to: today } },
    { label: "Last 3 months", range: { from: monthStartBack(today, 2), to: today } },
    { label: "Last 12 months", range: { from: monthStartBack(today, 11), to: today } },
    { label: "This financial year", range: { from: fyStart, to: today } },
  ];
}

/** Date-range picker (GET form, so the range stays in the URL) with quick presets. Hidden when printing. */
export function ReportToolbar({ id, range, basePath }: { id: string; range: DateRange; basePath: string }) {
  const today = todayISO();
  return (
    <>
      <div className="mb-5 rounded-xl border border-line bg-surface p-3 shadow-sm print:hidden sm:px-4">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <form className="flex flex-wrap items-end gap-3" role="search" method="get">
            <FormField label="From" htmlFor={`${id}-from`}>
              <Input id={`${id}-from`} type="date" name="from" defaultValue={range.from} className="w-40" />
            </FormField>
            <FormField label="To" htmlFor={`${id}-to`}>
              <Input id={`${id}-to`} type="date" name="to" defaultValue={range.to} className="w-40" />
            </FormField>
            <Button type="submit" variant="secondary">
              Apply
            </Button>
          </form>
          <div className="flex flex-wrap items-center gap-1.5" aria-label="Quick ranges" role="group">
            {presets(today).map((p) => {
              const on = p.range.from === range.from && p.range.to === range.to;
              return (
                <Link
                  key={p.label}
                  href={`${basePath}?${rangeQuery(p.range)}`}
                  prefetch={false}
                  aria-current={on ? "true" : undefined}
                  className={cn(
                    "inline-flex h-8 items-center rounded-full border px-3 text-[13px] font-medium transition-colors duration-150",
                    on ? "border-brand-600 bg-brand-600 text-white" : "border-line-strong bg-surface text-stone-700 hover:border-stone-400 hover:bg-stone-50",
                  )}
                >
                  {p.label}
                </Link>
              );
            })}
          </div>
        </div>
      </div>
      <p className="mb-4 hidden text-small text-muted print:block">
        Period: {formatDate(range.from)} to {formatDate(range.to)}
      </p>
    </>
  );
}

/** KPI row: pass StatCards. Use `cols={5}` for five cards. */
export function KpiGrid({ children, cols = 4 }: { children: React.ReactNode; cols?: 4 | 5 }) {
  return <div className={cn("mb-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 print:break-inside-avoid", cols === 5 && "xl:grid-cols-5")}>{children}</div>;
}

export type Col = { header: string; right?: boolean };

/** Report table card. `rows` cells are pre-formatted nodes; `foot` is an optional totals row. */
export function ReportTable({
  title,
  description,
  cols,
  rows,
  foot,
  empty = "No data in this period.",
  emptyHint = "Try a wider date range.",
  badge,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  cols: Col[];
  rows: React.ReactNode[][];
  foot?: React.ReactNode[];
  empty?: string;
  emptyHint?: string;
  /** shown at the right of the card header, e.g. a count */
  badge?: React.ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn("overflow-hidden print:break-inside-avoid", className)}>
      <div className="flex items-center justify-between gap-3 border-b border-line-soft px-5 py-3.5">
        <div className="min-w-0">
          <h2 className="text-section text-ink">{title}</h2>
          {description && <p className="mt-0.5 text-small text-muted">{description}</p>}
        </div>
        {badge}
      </div>
      {rows.length === 0 ? (
        <EmptyState compact title={empty} description={emptyHint} />
      ) : (
        <Table containerClassName="print:overflow-visible">
          <THead>
            <tr>
              {cols.map((c) => (
                <TH key={c.header} numeric={c.right}>
                  {c.header}
                </TH>
              ))}
            </tr>
          </THead>
          <TBody>
            {rows.map((r, i) => (
              <TR key={i}>
                {r.map((cell, j) => (
                  <TD key={j} numeric={cols[j]?.right}>
                    {cell}
                  </TD>
                ))}
              </TR>
            ))}
            {foot && (
              <TR className="bg-surface-2 font-semibold">
                {foot.map((cell, j) => (
                  <TD key={j} numeric={cols[j]?.right}>
                    {cell}
                  </TD>
                ))}
              </TR>
            )}
          </TBody>
        </Table>
      )}
    </Card>
  );
}

/** Small count chip for card headers. */
export function CountBadge({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "success" | "warning" | "danger" }) {
  return (
    <Badge tone={tone} dot={false}>
      {children}
    </Badge>
  );
}
