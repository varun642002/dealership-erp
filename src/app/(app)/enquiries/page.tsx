import Link from "next/link";
import { LayoutGrid, List, Plus } from "lucide-react";
import { EnquiryBoard } from "@/components/crm/EnquiryBoard";
import { first, qs } from "@/components/crm/Display";
import {
  Avatar, Button, ButtonLink, EmptyRow, FilterBar, FilterChip, FilterSelect, PageHeader, ResultCount, SearchInput, StatusBadge, Table,
  TableCard, TBody, TD, TH, THead, Tabs, TR,
} from "@/components/ui";
import { requirePerm } from "@/lib/auth";
import {
  ENQUIRY_SOURCES, ENQUIRY_SOURCE_LABELS, ENQUIRY_STATUSES, ENQUIRY_STATUS_LABELS, countEnquiriesByStatus, getAssignableUsers,
  isEnquiryStatus, listEnquiries, sourceLabel,
} from "@/lib/crm";
import { getDb } from "@/lib/db";
import { formatDate, todayISO } from "@/lib/dates";
import { formatINR } from "@/lib/money";

export const metadata = { title: "Enquiries" };

export default async function EnquiriesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePerm("enquiries.manage");
  const sp = await searchParams;
  const status = isEnquiryStatus(first(sp.status)) ? first(sp.status) : "";
  const q = first(sp.q).trim();
  const source = (ENQUIRY_SOURCES as readonly string[]).includes(first(sp.source)) ? first(sp.source) : "";
  const assignedRaw = first(sp.assigned);
  const assignedTo = assignedRaw === "me" ? user.id : Number.parseInt(assignedRaw, 10) || 0;
  const view = first(sp.view) === "board" ? "board" : "table";

  const db = getDb();
  const filter = { q, source, assignedTo: assignedTo || undefined };
  const rows = listEnquiries(db, { ...filter, status: view === "board" ? "" : status }, 200, 0);
  const counts = countEnquiriesByStatus(db, filter);
  const totalAll = ENQUIRY_STATUSES.reduce((n, s) => n + counts[s], 0);
  const users = getAssignableUsers(db);
  const today = todayISO();
  const hasFilter = Boolean(q || source || assignedTo || status);
  const keep = { q, source, assigned: assignedRaw };
  const viewHref = (v: "table" | "board") => `/enquiries${qs({ ...keep, status: v === "table" ? status : "", view: v === "board" ? "board" : "" })}`;

  return (
    <>
      <PageHeader
        title="Enquiries"
        description="Track every lead from first contact to won or lost."
        actions={
          <>
            <ButtonLink href="/followups" variant="secondary">Follow-ups</ButtonLink>
            <ButtonLink href="/enquiries/new"><Plus size={16} /> New enquiry</ButtonLink>
          </>
        }
        tabs={
          <Tabs
            variant="pill"
            label="View"
            active={view}
            items={[
              { label: "Table", value: "table", href: viewHref("table"), icon: <List size={15} /> },
              { label: "Board", value: "board", href: viewHref("board"), icon: <LayoutGrid size={15} /> },
            ]}
          />
        }
      />

      {view === "table" && (
        <nav aria-label="Pipeline status" className="mb-4 flex flex-wrap gap-2">
          <FilterChip href={`/enquiries${qs(keep)}`} active={!status} count={totalAll}>All</FilterChip>
          {ENQUIRY_STATUSES.map((s) => (
            <FilterChip key={s} href={`/enquiries${qs({ ...keep, status: s })}`} active={status === s} count={counts[s]}>
              {ENQUIRY_STATUS_LABELS[s]}
            </FilterChip>
          ))}
        </nav>
      )}

      {view === "board" ? (
        <>
          <div className="mb-4 rounded-xl border border-line bg-surface p-3 shadow-sm sm:px-4">
            <EnquiryFilters view={view} status={status} q={q} assignedRaw={assignedRaw} source={source} users={users} hasFilter={hasFilter} count={totalAll} />
          </div>
          <EnquiryBoard rows={rows} today={today} />
        </>
      ) : (
        <TableCard toolbar={<EnquiryFilters view={view} status={status} q={q} assignedRaw={assignedRaw} source={source} users={users} hasFilter={hasFilter} count={rows.length} />}>
          <Table stickyHeader>
            <THead>
              <TR>
                <TH>Customer</TH>
                <TH>Product interest</TH>
                <TH>Source</TH>
                <TH numeric>Budget</TH>
                <TH>Status</TH>
                <TH>Assigned to</TH>
                <TH>Next follow-up</TH>
                <TH>Created</TH>
              </TR>
            </THead>
            <TBody>
              {rows.length === 0 && (
                <EmptyRow
                  cols={8}
                  title={hasFilter ? "No enquiries match these filters" : "No enquiries yet"}
                  action={
                    hasFilter ? (
                      <ButtonLink href="/enquiries" variant="secondary" size="sm">Clear filters</ButtonLink>
                    ) : (
                      <ButtonLink href="/enquiries/new" size="sm">New enquiry</ButtonLink>
                    )
                  }
                >
                  {hasFilter ? "Try a different status or clear the filters." : "Record the first enquiry when a customer asks about a machine."}
                </EmptyRow>
              )}
              {rows.map((e) => (
                <TR key={e.id}>
                  <TD>
                    <div className="flex items-center gap-2.5">
                      <Avatar name={e.customer_name} size="sm" />
                      <div className="min-w-0">
                        <Link href={`/enquiries/${e.id}`} className="font-medium text-ink hover:text-brand-700 hover:underline">{e.customer_name}</Link>
                        <div className="text-small text-muted">{e.customer_phone}</div>
                      </div>
                    </div>
                  </TD>
                  <TD>{e.product_name ?? <span className="text-faint">Not decided</span>}</TD>
                  <TD className="text-muted">{sourceLabel(e.source)}</TD>
                  <TD numeric className="whitespace-nowrap">{e.budget !== null ? formatINR(e.budget) : <span className="text-faint">&mdash;</span>}</TD>
                  <TD><StatusBadge status={e.status} /></TD>
                  <TD className="whitespace-nowrap">{e.assigned_name ?? <span className="text-faint">Unassigned</span>}</TD>
                  <TD className="whitespace-nowrap">
                    {e.next_followup && e.status !== "won" && e.status !== "lost" ? (
                      <span className={e.next_followup < today ? "font-medium text-danger-ink" : undefined}>
                        {formatDate(e.next_followup)}
                        {e.next_followup < today && <span className="ml-1.5 text-small">overdue</span>}
                      </span>
                    ) : (
                      <span className="text-faint">&mdash;</span>
                    )}
                  </TD>
                  <TD className="whitespace-nowrap text-muted">{formatDate(e.created_at)}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </TableCard>
      )}
    </>
  );
}

function EnquiryFilters({
  view,
  status,
  q,
  assignedRaw,
  source,
  users,
  hasFilter,
  count,
}: {
  view: "table" | "board";
  status: string;
  q: string;
  assignedRaw: string;
  source: string;
  users: { id: number; name: string }[];
  hasFilter: boolean;
  count: number;
}) {
  return (
    <FilterBar>
      {view === "board" && <input type="hidden" name="view" value="board" />}
      {view === "table" && status && <input type="hidden" name="status" value={status} />}
      <SearchInput name="q" defaultValue={q} placeholder="Search customer, phone or product" aria-label="Search enquiries" />
      <FilterSelect name="assigned" defaultValue={assignedRaw} aria-label="Assigned to">
        <option value="">Anyone</option>
        <option value="me">Assigned to me</option>
        {users.map((u) => (
          <option key={u.id} value={u.id}>{u.name}</option>
        ))}
      </FilterSelect>
      <FilterSelect name="source" defaultValue={source} aria-label="Source">
        <option value="">All sources</option>
        {ENQUIRY_SOURCES.map((s) => (
          <option key={s} value={s}>{ENQUIRY_SOURCE_LABELS[s]}</option>
        ))}
      </FilterSelect>
      <Button type="submit" variant="secondary">Filter</Button>
      {hasFilter && <ButtonLink href={view === "board" ? "/enquiries?view=board" : "/enquiries"} variant="ghost">Clear</ButtonLink>}
      <ResultCount>{count} enquir{count === 1 ? "y" : "ies"}</ResultCount>
    </FilterBar>
  );
}
