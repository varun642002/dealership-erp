import Link from "next/link";
import { notFound } from "next/navigation";
import { FileText, Pencil } from "lucide-react";
import { DefList, EmptyState, EnquiryStatusBadge, telHref } from "@/components/crm/Display";
import { AddFollowupForm, FollowupButtons, NoteForm, StatusControl } from "@/components/crm/EnquiryControls";
import { Avatar, Badge, ButtonLink, Card, PageHeader, StatCard } from "@/components/ui";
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

  const nextOpen = followups.find((f) => !f.done);

  return (
    <>
      <PageHeader
        backHref="/enquiries"
        backLabel="All enquiries"
        title={`Enquiry #${e.id}`}
        description={`${e.customer_name} - ${e.product_name ?? "no product selected"}`}
        badges={<EnquiryStatusBadge status={e.status} />}
        actions={
          <>
            <ButtonLink href={`/enquiries/${e.id}/edit`} variant="secondary">
              <Pencil size={16} /> Edit
            </ButtonLink>
            {can(user.role, "sales.create") && (
              <ButtonLink href={`/sales/quotations/new?enquiry=${e.id}&customer=${e.customer_id}`}>
                <FileText size={16} /> Create quotation
              </ButtonLink>
            )}
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Budget" value={e.budget !== null ? formatINR(e.budget) : "Not given"} />
        <StatCard label="Source" value={<span className="text-section">{e.source ? sourceLabel(e.source) : "Not recorded"}</span>} />
        <StatCard label="Assigned to" value={<span className="text-section">{e.assigned_name ?? "Unassigned"}</span>} />
        <StatCard
          label="Next follow-up"
          value={
            <span className={`text-section ${nextOpen && nextOpen.due_date < today && !closed ? "text-danger-ink" : ""}`}>
              {nextOpen && !closed ? formatDate(nextOpen.due_date) : "None scheduled"}
            </span>
          }
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card title="Details" actions={<EnquiryStatusBadge status={e.status} />}>
            <div className="space-y-5">
              <DefList
                items={[
                  [
                    "Customer",
                    <Link key="c" href={`/customers/${e.customer_id}`} className="inline-flex items-center gap-2 text-brand-700 hover:underline">
                      <Avatar name={e.customer_name} size="xs" />
                      {e.customer_name} ({customerCode(e.customer_id)})
                    </Link>,
                  ],
                  ["Phone", <a key="p" href={telHref(e.customer_phone)} className="hover:text-brand-700 hover:underline">{e.customer_phone}</a>],
                  ["Product of interest", e.product_name],
                  ["Source", e.source ? sourceLabel(e.source) : null],
                  ["Budget", e.budget !== null ? formatINR(e.budget) : null],
                  ["Assigned to", e.assigned_name],
                  ["Created", formatDate(e.created_at)],
                ]}
              />
              <div className="border-t border-line-soft pt-4">
                <p className="mb-2 text-label text-muted">Move to stage</p>
                <StatusControl enquiryId={e.id} status={e.status} />
              </div>
            </div>
          </Card>

          <Card title="Notes" description="Newest note last. Notes are kept with the enquiry.">
            <div className="space-y-4">
              {notes.length === 0 ? (
                <p className="text-body text-muted">No notes yet. Add the first one below.</p>
              ) : (
                <ul className="space-y-2.5">
                  {notes.map((n, i) => (
                    <li key={i} className="whitespace-pre-wrap rounded-lg border border-line-soft bg-surface-2 px-3.5 py-2.5 text-body text-stone-800">{n}</li>
                  ))}
                </ul>
              )}
              <NoteForm enquiryId={e.id} />
            </div>
          </Card>
        </div>

        <Card title="Follow-ups" className="self-start">
          <div className="space-y-4">
            {followups.length === 0 ? (
              <EmptyState title="No follow-ups scheduled" hint={closed ? "This enquiry is closed." : "Add one so this lead is not forgotten."} />
            ) : (
              <ul className="divide-y divide-line-soft">
                {followups.map((f) => {
                  const overdue = !f.done && f.due_date < today;
                  return (
                    <li key={f.id} className="space-y-1 py-3 first:pt-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-body font-medium ${f.done ? "text-faint line-through" : overdue ? "text-danger-ink" : "text-ink"}`}>
                          {formatDate(f.due_date)}
                        </span>
                        {f.done ? <Badge tone="success">Done</Badge> : overdue ? <Badge tone="danger">Overdue</Badge> : f.due_date === today ? <Badge tone="warning">Today</Badge> : <Badge tone="neutral">Upcoming</Badge>}
                      </div>
                      {f.note && <p className="text-body text-stone-600">{f.note}</p>}
                      <FollowupButtons id={f.id} done={f.done === 1} allowDelete />
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="border-t border-line-soft pt-4">
              <AddFollowupForm enquiryId={e.id} today={today} />
            </div>
          </div>
        </Card>
      </div>
    </>
  );
}
