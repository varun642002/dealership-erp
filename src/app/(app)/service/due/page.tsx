import { Wrench } from "lucide-react";
import {
  Avatar, Badge, Button, ButtonLink, EmptyRow, FilterBar, FilterChip, PageHeader, ResultCount, SearchInput, Table, TableCard, TBody, TD, TH, THead, TR,
} from "@/components/ui";
import { requirePerm } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { can } from "@/lib/permissions";
import { SERVICE_INTERVAL_DAYS } from "@/lib/service/constants";
import { listServiceDue } from "@/lib/service/queries";

export const metadata = { title: "Service due" };

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

const SCOPES = [
  ["overdue", "Overdue"],
  ["soon", "Due in 30 days"],
  ["all", "All machines"],
] as const;

export default async function ServiceDuePage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requirePerm("service.view");
  const sp = await searchParams;
  const q = one(sp.q).trim();
  const raw = one(sp.scope);
  const scope = raw === "soon" || raw === "all" ? raw : "overdue";
  const rows = listServiceDue(getDb(), { q, scope });
  const manage = can(user.role, "service.manage");

  const href = (s: string) => `/service/due?${new URLSearchParams({ ...(q ? { q } : {}), scope: s }).toString()}`;

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Service", href: "/service/jobs" }, { label: "Service due" }]}
        title="Service due"
        description={`Machines due for periodic service: ${Math.round(SERVICE_INTERVAL_DAYS / 30)} months after delivery or the last completed service.`}
        actions={
          <ButtonLink href="/service/jobs" variant="secondary">
            Job cards
          </ButtonLink>
        }
      />
      <nav aria-label="Scope" className="mb-4 flex flex-wrap gap-2">
        {SCOPES.map(([key, label]) => (
          <FilterChip key={key} href={href(key)} active={scope === key}>
            {label}
          </FilterChip>
        ))}
      </nav>
      <TableCard
        toolbar={
          <FilterBar action="/service/due">
            <input type="hidden" name="scope" value={scope} />
            <SearchInput name="q" defaultValue={q} placeholder="Search customer, phone, machine, chassis no." aria-label="Search" />
            <Button type="submit" variant="secondary">
              Search
            </Button>
            {q && (
              <ButtonLink href={href(scope)} variant="ghost">
                Clear
              </ButtonLink>
            )}
            <ResultCount>
              {rows.length} machine{rows.length === 1 ? "" : "s"}
            </ResultCount>
          </FilterBar>
        }
      >
        <Table stickyHeader>
          <THead>
            <TR>
              <TH>Customer</TH>
              <TH>Phone</TH>
              <TH>Machine</TH>
              <TH>Last service or delivery</TH>
              <TH>Next service due</TH>
              {manage && <TH numeric />}
            </TR>
          </THead>
          <TBody>
            {rows.length === 0 && (
              <EmptyRow cols={manage ? 6 : 5} icon={<Wrench />} title="No machines are due for service">
                {scope === "overdue" ? "Nothing is overdue right now. Check the next 30 days to plan ahead." : "No machines match this view."}
              </EmptyRow>
            )}
            {rows.map((r) => (
              <TR key={r.machine_unit_id}>
                <TD>
                  <div className="flex items-center gap-2.5">
                    <Avatar name={r.customer_name} size="sm" />
                    <div className="min-w-0">
                      <div className="font-medium text-ink">{r.customer_name}</div>
                      {r.village && <div className="text-small text-muted">{r.village}</div>}
                    </div>
                  </div>
                </TD>
                <TD className="whitespace-nowrap">
                  <a href={`tel:${r.customer_phone}`} className="text-brand-700 hover:underline">
                    {r.customer_phone}
                  </a>
                </TD>
                <TD>
                  <div className="text-ink">{r.product_name}</div>
                  <div className="text-small text-muted">Chassis {r.chassis_no}</div>
                </TD>
                <TD className="whitespace-nowrap text-stone-600">
                  {formatDate(r.last_date)}
                  <span className="ml-1 text-small text-faint">({r.last_kind === "service" ? "service" : "delivery"})</span>
                </TD>
                <TD className="whitespace-nowrap">
                  <span className="mr-2 tabular-nums">{formatDate(r.due_date)}</span>
                  <DueChip daysOverdue={r.days_overdue} />
                </TD>
                {manage && (
                  <TD numeric>
                    <ButtonLink href={`/service/jobs/new?customer=${r.customer_id}&unit=${r.machine_unit_id}`} variant="secondary" size="sm">
                      Create job card
                    </ButtonLink>
                  </TD>
                )}
              </TR>
            ))}
          </TBody>
        </Table>
      </TableCard>
    </>
  );
}

/** Red when overdue, amber inside the next 30 days, green beyond that. */
function DueChip({ daysOverdue }: { daysOverdue: number }) {
  if (daysOverdue > 0) return <Badge tone="danger">{daysOverdue} day{daysOverdue === 1 ? "" : "s"} overdue</Badge>;
  const left = -daysOverdue;
  if (left <= 30) return <Badge tone="warning">{left === 0 ? "Due today" : `in ${left} day${left === 1 ? "" : "s"}`}</Badge>;
  return <Badge tone="success">in {left} days</Badge>;
}
