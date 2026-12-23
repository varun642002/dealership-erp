import Link from "next/link";
import { CalendarCheck, CalendarClock, CalendarDays, Phone } from "lucide-react";
import { daysBetween, EmptyState, first, telHref } from "@/components/crm/Display";
import { FollowupButtons } from "@/components/crm/EnquiryControls";
import { Badge, ButtonLink, Card, PageHeader, StatCard } from "@/components/ui";
import type { Tone } from "@/components/ui";
import { requirePerm } from "@/lib/auth";
import { listOpenFollowups, listRecentDoneFollowups, type FollowupRow } from "@/lib/crm";
import { getDb } from "@/lib/db";
import { formatDate, todayISO } from "@/lib/dates";

export const metadata = { title: "Follow-ups" };

function dueLabel(f: FollowupRow, today: string): string {
  const d = daysBetween(today, f.due_date);
  if (d === 0) return "Today";
  if (d < 0) return `${-d} day${d === -1 ? "" : "s"} overdue`;
  if (d === 1) return "Tomorrow";
  return formatDate(f.due_date);
}

function Row({ f, tone, today }: { f: FollowupRow; tone: Tone; today: string }) {
  const done = f.done === 1;
  return (
    <li className="flex items-start gap-3 px-4 py-3 sm:px-5">
      <div className="pt-0.5">
        <FollowupButtons id={f.id} done={done} variant="check" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <Link href={`/enquiries/${f.enquiry_id}`} className={`text-body font-medium hover:underline ${done ? "text-muted line-through" : "text-ink"}`}>
            {f.customer_name}
          </Link>
          <Badge tone={tone} size="sm">{done ? formatDate(f.due_date) : dueLabel(f, today)}</Badge>
          {f.product_name && <span className="text-small text-muted">{f.product_name}</span>}
        </div>
        <p className={`mt-0.5 text-body ${done ? "text-faint" : "text-stone-700"}`}>{f.note || "Follow up with customer"}</p>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-small text-muted">
          <a href={telHref(f.customer_phone)} className="inline-flex items-center gap-1 hover:text-brand-700">
            <Phone size={12} aria-hidden /> {f.customer_phone}
          </a>
          {f.user_name && <span>Owner: {f.user_name}</span>}
        </p>
      </div>
    </li>
  );
}

function Section({
  title,
  icon,
  rows,
  tone,
  today,
  empty,
  accent,
}: {
  title: string;
  icon: React.ReactNode;
  rows: FollowupRow[];
  tone: Tone;
  today: string;
  empty: string;
  accent: string;
}) {
  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          <span className={`flex size-6 items-center justify-center rounded-md ${accent} [&_svg]:size-3.5`}>{icon}</span>
          {title}
          <span className="rounded-full bg-stone-100 px-1.5 text-[11px] leading-[18px] font-medium text-stone-600 tabular-nums">{rows.length}</span>
        </span>
      }
      padding="none"
    >
      {rows.length === 0 ? <EmptyState title={empty} /> : <ul className="divide-y divide-line-soft">{rows.map((f) => <Row key={f.id} f={f} tone={tone} today={today} />)}</ul>}
    </Card>
  );
}

export default async function FollowupsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePerm("enquiries.manage");
  const mine = first((await searchParams).mine) === "1";
  const db = getDb();
  const today = todayISO();
  const { overdue, today: dueToday, upcoming } = listOpenFollowups(db, today, mine ? user.id : undefined);
  const done = listRecentDoneFollowups(db, 8, mine ? user.id : undefined);

  return (
    <>
      <PageHeader
        title="Follow-ups"
        description={mine ? "Your calls and visits, grouped by when they are due." : "Calls and visits to make so no lead goes cold."}
        breadcrumbs={[{ label: "Enquiries", href: "/enquiries" }, { label: "Follow-ups" }]}
        actions={
          <>
            <ButtonLink href={mine ? "/followups" : "/followups?mine=1"} variant="secondary">{mine ? "Show everyone's" : "Show only mine"}</ButtonLink>
            <ButtonLink href="/enquiries" variant="secondary">All enquiries</ButtonLink>
          </>
        }
      />
      <div className="mb-6 grid grid-cols-3 gap-3">
        <StatCard label="Overdue" value={<span className={overdue.length ? "text-danger-ink" : undefined}>{overdue.length}</span>} />
        <StatCard label="Due today" value={dueToday.length} />
        <StatCard label="Upcoming" value={upcoming.length} />
      </div>
      <div className="space-y-5">
        <Section title="Overdue" icon={<CalendarClock />} accent="bg-danger-soft text-danger-ink" rows={overdue} tone="danger" today={today} empty="Nothing overdue. You are up to date." />
        <Section title="Due today" icon={<CalendarCheck />} accent="bg-warning-soft text-warning-ink" rows={dueToday} tone="warning" today={today} empty="No follow-ups due today." />
        <Section title="Upcoming" icon={<CalendarDays />} accent="bg-neutral-soft text-neutral-ink" rows={upcoming} tone="neutral" today={today} empty="No upcoming follow-ups scheduled. Add one from an enquiry." />
        {done.length > 0 && <Section title="Recently completed" icon={<CalendarCheck />} accent="bg-success-soft text-success-ink" rows={done} tone="success" today={today} empty="" />}
      </div>
    </>
  );
}
