import Link from "next/link";
import { EmptyState, EnquiryStatusBadge, first, qs } from "@/components/crm/Display";
import { Button, ButtonLink, Card, Input, PageHeader, Select, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { requirePerm } from "@/lib/auth";
import {
  ENQUIRY_SOURCES, ENQUIRY_SOURCE_LABELS, ENQUIRY_STATUSES, ENQUIRY_STATUS_LABELS, countEnquiriesByStatus, getAssignableUsers,
  isEnquiryStatus, listEnquiries, sourceLabel,
} from "@/lib/crm";
import { getDb } from "@/lib/db";
import { formatDate, todayISO } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { cn } from "@/lib/cn";

export const metadata = { title: "Enquiries" };

export default async function EnquiriesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePerm("enquiries.manage");
  const sp = await searchParams;
  const status = isEnquiryStatus(first(sp.status)) ? first(sp.status) : "";
  const q = first(sp.q).trim();
  const source = (ENQUIRY_SOURCES as readonly string[]).includes(first(sp.source)) ? first(sp.source) : "";
  const assignedRaw = first(sp.assigned);
  const assignedTo = assignedRaw === "me" ? user.id : Number.parseInt(assignedRaw, 10) || 0;

  const db = getDb();
  const filter = { q, source, assignedTo: assignedTo || undefined };
  const rows = listEnquiries(db, { ...filter, status }, 200, 0);
  const counts = countEnquiriesByStatus(db, filter);
  const totalAll = ENQUIRY_STATUSES.reduce((n, s) => n + counts[s], 0);
  const users = getAssignableUsers(db);
  const today = todayISO();
  const hasFilter = Boolean(q || source || assignedTo || status);
  const keep = { q, source, assigned: assignedRaw };

  return (
    <>
      <PageHeader
        title="Enquiries"
        description="Track every lead from first contact to won or lost."
        actions={
          <>
            <ButtonLink href="/followups" variant="secondary">Follow-ups</ButtonLink>
            <ButtonLink href="/enquiries/new">New enquiry</ButtonLink>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2" aria-label="Pipeline status">
        <Link
          href={`/enquiries${qs(keep)}`}
          className={cn("rounded-full border px-3 py-1.5 text-sm", !status ? "border-brand-600 bg-brand-600 text-white" : "border-stone-300 bg-white text-stone-700 hover:bg-stone-50")}
        >
          All <span className="ml-1 opacity-80">{totalAll}</span>
        </Link>
        {ENQUIRY_STATUSES.map((s) => (
          <Link
            key={s}
            href={`/enquiries${qs({ ...keep, status: s })}`}
            className={cn("rounded-full border px-3 py-1.5 text-sm", status === s ? "border-brand-600 bg-brand-600 text-white" : "border-stone-300 bg-white text-stone-700 hover:bg-stone-50")}
          >
            {ENQUIRY_STATUS_LABELS[s]} <span className="ml-1 opacity-80">{counts[s]}</span>
          </Link>
        ))}
      </div>

      <form method="get" className="mb-4 grid gap-3 sm:grid-cols-[1fr_11rem_11rem_auto]">
        {status && <input type="hidden" name="status" value={status} />}
        <Input name="q" defaultValue={q} placeholder="Search customer, phone or product" aria-label="Search enquiries" />
        <Select name="assigned" defaultValue={assignedRaw} aria-label="Assigned to">
          <option value="">Anyone</option>
          <option value="me">Assigned to me</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>{u.name}</option>
          ))}
        </Select>
        <Select name="source" defaultValue={source} aria-label="Source">
          <option value="">All sources</option>
          {ENQUIRY_SOURCES.map((s) => (
            <option key={s} value={s}>{ENQUIRY_SOURCE_LABELS[s]}</option>
          ))}
        </Select>
        <div className="flex gap-2">
          <Button type="submit">Filter</Button>
          {hasFilter && <ButtonLink href="/enquiries" variant="ghost">Clear</ButtonLink>}
        </div>
      </form>

      <Card>
        {rows.length === 0 ? (
          <EmptyState
            title={hasFilter ? "No enquiries match these filters" : "No enquiries yet"}
            hint={hasFilter ? "Try a different status or clear the filters." : "Record the first enquiry when a customer asks about a machine."}
            action={!hasFilter ? <ButtonLink href="/enquiries/new">New enquiry</ButtonLink> : undefined}
          />
        ) : (
          <Table>
            <THead>
              <TR>
                <TH>Date</TH>
                <TH>Customer</TH>
                <TH>Product interest</TH>
                <TH>Source</TH>
                <TH className="text-right">Budget</TH>
                <TH>Status</TH>
                <TH>Assigned to</TH>
                <TH>Next follow-up</TH>
              </TR>
            </THead>
            <TBody>
              {rows.map((e) => (
                <TR key={e.id}>
                  <TD className="whitespace-nowrap text-stone-500">{formatDate(e.created_at)}</TD>
                  <TD>
                    <Link href={`/enquiries/${e.id}`} className="font-medium text-brand-700 hover:underline">{e.customer_name}</Link>
                    <div className="text-xs text-stone-500">{e.customer_phone}</div>
                  </TD>
                  <TD>{e.product_name ?? <span className="text-stone-400">Not decided</span>}</TD>
                  <TD>{sourceLabel(e.source)}</TD>
                  <TD className="text-right">{e.budget !== null ? formatINR(e.budget) : "-"}</TD>
                  <TD><EnquiryStatusBadge status={e.status} /></TD>
                  <TD>{e.assigned_name ?? "-"}</TD>
                  <TD className="whitespace-nowrap">
                    {e.next_followup && e.status !== "won" && e.status !== "lost" ? (
                      <span className={e.next_followup < today ? "font-medium text-red-700" : undefined}>{formatDate(e.next_followup)}</span>
                    ) : (
                      <span className="text-stone-400">-</span>
                    )}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>
    </>
  );
}
