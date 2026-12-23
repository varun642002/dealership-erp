import Link from "next/link";
import { EmptyState, first } from "@/components/crm/Display";
import { FollowupButtons } from "@/components/crm/EnquiryControls";
import { Badge, ButtonLink, Card, CardHeader, PageHeader, StatCard } from "@/components/ui";
import { requirePerm } from "@/lib/auth";
import { listOpenFollowups, listRecentDoneFollowups, type FollowupRow } from "@/lib/crm";
import { getDb } from "@/lib/db";
import { formatDate, todayISO } from "@/lib/dates";

export const metadata = { title: "Follow-ups" };

function Row({ f, tone }: { f: FollowupRow; tone: "red" | "amber" | "gray" | "green" }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
      <div className="min-w-0 space-y-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/enquiries/${f.enquiry_id}`} className="text-sm font-medium text-brand-700 hover:underline">{f.customer_name}</Link>
          <Badge tone={tone}>{formatDate(f.due_date)}</Badge>
          {f.product_name && <span className="text-xs text-stone-500">{f.product_name}</span>}
        </div>
        <p className="text-sm text-stone-600">{f.note || "Follow up with customer"}</p>
        <p className="text-xs text-stone-400">{f.customer_phone}</p>
      </div>
      <FollowupButtons id={f.id} done={f.done === 1} />
    </li>
  );
}

function Section({ title, rows, tone, empty }: { title: string; rows: FollowupRow[]; tone: "red" | "amber" | "gray" | "green"; empty: string }) {
  return (
    <Card className="mb-6">
      <CardHeader title={`${title} (${rows.length})`} />
      {rows.length === 0 ? <EmptyState title={empty} /> : <ul className="divide-y divide-stone-100">{rows.map((f) => <Row key={f.id} f={f} tone={tone} />)}</ul>}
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
        description="Calls and visits to make so no lead goes cold."
        actions={
          <>
            <ButtonLink href={mine ? "/followups" : "/followups?mine=1"} variant="secondary">{mine ? "Show everyone's" : "Show only mine"}</ButtonLink>
            <ButtonLink href="/enquiries" variant="secondary">All enquiries</ButtonLink>
          </>
        }
      />
      <div className="mb-6 grid grid-cols-3 gap-3">
        <StatCard label="Overdue" value={<span className={overdue.length ? "text-red-700" : undefined}>{overdue.length}</span>} />
        <StatCard label="Due today" value={dueToday.length} />
        <StatCard label="Upcoming" value={upcoming.length} />
      </div>
      <Section title="Overdue" rows={overdue} tone="red" empty="Nothing overdue. Well done." />
      <Section title="Due today" rows={dueToday} tone="amber" empty="No follow-ups due today." />
      <Section title="Upcoming" rows={upcoming} tone="gray" empty="No upcoming follow-ups scheduled." />
      {done.length > 0 && <Section title="Recently completed" rows={done} tone="green" empty="" />}
    </>
  );
}
