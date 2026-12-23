import Link from "next/link";
import { notFound } from "next/navigation";
import { DefList, EmptyState, EnquiryStatusBadge } from "@/components/crm/Display";
import { AddFollowupForm, FollowupButtons, NoteForm, StatusControl } from "@/components/crm/EnquiryControls";
import { Badge, ButtonLink, Card, CardBody, CardHeader, PageHeader } from "@/components/ui";
import { requirePerm } from "@/lib/auth";
import { customerCode, getEnquiry, listFollowupsForEnquiry, sourceLabel } from "@/lib/crm";
import { getDb } from "@/lib/db";
import { formatDate, todayISO } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { can } from "@/lib/permissions";

export const metadata = { title: "Enquiry" };

export default async function EnquiryPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePerm("enquiries.manage");
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const db = getDb();
  const e = getEnquiry(db, id);
  if (!e) notFound();
  const followups = listFollowupsForEnquiry(db, id);
  const today = todayISO();
  const closed = e.status === "won" || e.status === "lost";
  const notes = e.notes ? e.notes.split(/\n{2,}/).filter(Boolean) : [];

  return (
    <>
      <PageHeader
        title={`Enquiry #${e.id}`}
        description={`${e.customer_name} - ${e.product_name ?? "no product selected"}`}
        actions={
          <>
            <ButtonLink href="/enquiries" variant="ghost">Back to enquiries</ButtonLink>
            <ButtonLink href={`/enquiries/${e.id}/edit`} variant="secondary">Edit</ButtonLink>
            {can(user.role, "sales.create") && (
              <ButtonLink href={`/sales/quotations/new?enquiry=${e.id}&customer=${e.customer_id}`}>Create quotation</ButtonLink>
            )}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Details" actions={<EnquiryStatusBadge status={e.status} />} />
            <CardBody className="space-y-5">
              <DefList
                items={[
                  [
                    "Customer",
                    <Link key="c" href={`/customers/${e.customer_id}`} className="text-brand-700 hover:underline">
                      {e.customer_name} ({customerCode(e.customer_id)})
                    </Link>,
                  ],
                  ["Phone", e.customer_phone],
                  ["Product of interest", e.product_name],
                  ["Source", e.source ? sourceLabel(e.source) : null],
                  ["Budget", e.budget !== null ? formatINR(e.budget) : null],
                  ["Assigned to", e.assigned_name],
                  ["Created", formatDate(e.created_at)],
                ]}
              />
              <div>
                <p className="mb-2 text-xs font-medium uppercase tracking-wide text-stone-500">Move to stage</p>
                <StatusControl enquiryId={e.id} status={e.status} />
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Notes" />
            <CardBody className="space-y-4">
              {notes.length === 0 ? (
                <p className="text-sm text-stone-500">No notes yet.</p>
              ) : (
                <ul className="space-y-3">
                  {notes.map((n, i) => (
                    <li key={i} className="whitespace-pre-wrap rounded-lg bg-stone-50 px-3 py-2 text-sm text-stone-800">{n}</li>
                  ))}
                </ul>
              )}
              <NoteForm enquiryId={e.id} />
            </CardBody>
          </Card>
        </div>

        <Card className="self-start">
          <CardHeader title="Follow-ups" />
          <CardBody className="space-y-4">
            {followups.length === 0 ? (
              <EmptyState title="No follow-ups scheduled" hint={closed ? "This enquiry is closed." : "Add one so this lead is not forgotten."} />
            ) : (
              <ul className="divide-y divide-stone-100">
                {followups.map((f) => {
                  const overdue = !f.done && f.due_date < today;
                  return (
                    <li key={f.id} className="space-y-1 py-3 first:pt-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-sm font-medium ${f.done ? "text-stone-400 line-through" : overdue ? "text-red-700" : "text-stone-900"}`}>
                          {formatDate(f.due_date)}
                        </span>
                        {f.done ? <Badge tone="green">Done</Badge> : overdue ? <Badge tone="red">Overdue</Badge> : f.due_date === today ? <Badge tone="amber">Today</Badge> : <Badge>Upcoming</Badge>}
                      </div>
                      {f.note && <p className="text-sm text-stone-600">{f.note}</p>}
                      <FollowupButtons id={f.id} done={f.done === 1} allowDelete />
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="border-t border-stone-100 pt-4">
              <AddFollowupForm enquiryId={e.id} today={today} />
            </div>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
