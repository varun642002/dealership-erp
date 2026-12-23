import Link from "next/link";
import { CalendarClock, LayoutGrid, List, Plus, ShieldCheck, Wrench } from "lucide-react";
import { JobStatusBadge, JobTypeBadge } from "@/components/service/badges";
import {
  Avatar, Badge, Button, ButtonLink, EmptyRow, FilterBar, FilterChip, FilterSelect, Input, PageHeader, ResultCount, SearchInput, Table, TableCard,
  TBody, TD, TH, THead, Tabs, TR,
} from "@/components/ui";
import { requirePerm } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { getDb } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { can } from "@/lib/permissions";
import { formatINR } from "@/lib/money";
import { isJobStatus, JOB_STATUSES, STATUS_LABELS, type JobStatus } from "@/lib/service/constants";
import { jobStatusCounts, listJobs, listTechnicians, type JobListRow } from "@/lib/service/queries";

export const metadata = { title: "Job cards" };

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const dateOk = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");

export default async function JobsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requirePerm("service.view");
  const sp = await searchParams;
  const q = one(sp.q).trim();
  const statusRaw = one(sp.status);
  const status: JobStatus | "" = isJobStatus(statusRaw) ? statusRaw : "";
  const tech = Number(one(sp.tech)) || null;
  const from = dateOk(one(sp.from));
  const to = dateOk(one(sp.to));
  const view = one(sp.view) === "board" ? "board" : "list";

  const db = getDb();
  const base = { q, technicianId: tech, from, to };
  const counts = jobStatusCounts(db, base);
  const jobs = listJobs(db, { ...base, status: view === "board" ? "" : status, limit: view === "board" ? 300 : 200 });
  const technicians = listTechnicians(db);

  const href = (over: Record<string, string>) => {
    const p = new URLSearchParams();
    const cur: Record<string, string> = { q, status, tech: tech ? String(tech) : "", from, to, view: view === "board" ? "board" : "" };
    for (const [k, v] of Object.entries({ ...cur, ...over })) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `/service/jobs?${s}` : "/service/jobs";
  };

  return (
    <>
      <PageHeader
        title="Job cards"
        description="Service jobs from reception to delivery."
        actions={
          <>
            <ButtonLink href="/service/due" variant="secondary">
              <CalendarClock size={16} /> Service due
            </ButtonLink>
            <ButtonLink href="/service/warranties" variant="secondary">
              <ShieldCheck size={16} /> Warranties
            </ButtonLink>
            {can(user.role, "service.manage") && (
              <ButtonLink href="/service/jobs/new">
                <Plus size={16} /> New job card
              </ButtonLink>
            )}
          </>
        }
        tabs={
          <Tabs
            variant="pill"
            label="View"
            active={view}
            items={[
              { label: "List", value: "list", href: href({ view: "" }), icon: <List size={15} /> },
              { label: "Board", value: "board", href: href({ view: "board", status: "" }), icon: <LayoutGrid size={15} /> },
            ]}
          />
        }
      />

      {view === "list" && (
        <nav aria-label="Job status" className="mb-4 flex flex-wrap gap-2">
          <FilterChip href={href({ status: "" })} active={status === ""} count={counts.all}>All</FilterChip>
          {JOB_STATUSES.map((s) => (
            <FilterChip key={s} href={href({ status: s, view: "" })} active={status === s} count={counts[s]}>
              {STATUS_LABELS[s]}
            </FilterChip>
          ))}
        </nav>
      )}

      {view === "board" ? (
        <>
          <div className="mb-4 rounded-xl border border-line bg-surface p-3 shadow-sm sm:px-4">
            <JobFilters view={view} status={status} q={q} tech={tech} from={from} to={to} technicians={technicians} count={counts.all} />
          </div>
          <Board jobs={jobs} counts={counts} />
        </>
      ) : (
        <TableCard toolbar={<JobFilters view={view} status={status} q={q} tech={tech} from={from} to={to} technicians={technicians} count={jobs.length} />}>
          <JobTable jobs={jobs} />
        </TableCard>
      )}
    </>
  );
}

function JobFilters({
  view,
  status,
  q,
  tech,
  from,
  to,
  technicians,
  count,
}: {
  view: "list" | "board";
  status: string;
  q: string;
  tech: number | null;
  from: string;
  to: string;
  technicians: { id: number; name: string }[];
  count: number;
}) {
  return (
    <FilterBar action="/service/jobs">
      {view === "board" && <input type="hidden" name="view" value="board" />}
      {status && view === "list" && <input type="hidden" name="status" value={status} />}
      <SearchInput name="q" defaultValue={q} placeholder="Search job no., customer, phone, machine" aria-label="Search" />
      <FilterSelect name="tech" defaultValue={tech ? String(tech) : ""} aria-label="Technician">
        <option value="">All technicians</option>
        {technicians.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </FilterSelect>
      <Input name="from" type="date" defaultValue={from} aria-label="Opened from" className="w-auto" />
      <Input name="to" type="date" defaultValue={to} aria-label="Opened to" className="w-auto" />
      <Button type="submit" variant="secondary">Filter</Button>
      <ButtonLink href={view === "board" ? "/service/jobs?view=board" : "/service/jobs"} variant="ghost">
        Reset
      </ButtonLink>
      <ResultCount>
        {count} job{count === 1 ? "" : "s"}
      </ResultCount>
    </FilterBar>
  );
}

function JobTable({ jobs }: { jobs: JobListRow[] }) {
  return (
    <Table stickyHeader>
      <THead>
        <TR>
          <TH>Job no.</TH>
          <TH>Customer</TH>
          <TH>Machine</TH>
          <TH>Type</TH>
          <TH>Status</TH>
          <TH>Technician</TH>
          <TH>Opened</TH>
          <TH numeric>Total</TH>
        </TR>
      </THead>
      <TBody>
        {jobs.length === 0 && (
          <EmptyRow cols={8} title="No job cards found" action={<ButtonLink href="/service/jobs" variant="secondary" size="sm">Clear filters</ButtonLink>}>
            Nothing matches these filters. Open a job card when a machine comes in for service.
          </EmptyRow>
        )}
        {jobs.map((j) => (
          <TR key={j.id}>
            <TD className="whitespace-nowrap">
              <Link href={`/service/jobs/${j.id}`} className="font-medium text-brand-700 hover:underline">
                {j.job_no}
              </Link>
            </TD>
            <TD>
              <div className="flex items-center gap-2.5">
                <Avatar name={j.customer_name} size="sm" />
                <div className="min-w-0">
                  <div className="whitespace-nowrap font-medium text-ink">{j.customer_name}</div>
                  <div className="text-small text-muted">{j.customer_phone}</div>
                </div>
              </div>
            </TD>
            <TD className="max-w-[10rem] truncate text-stone-600" title={j.machine ?? ""}>
              {j.machine ?? <span className="text-faint">&mdash;</span>}
            </TD>
            <TD>
              <JobTypeBadge type={j.type} />
            </TD>
            <TD>
              <JobStatusBadge status={j.status} />
            </TD>
            <TD className="text-stone-600">{j.technician_name ?? <span className="text-faint">Unassigned</span>}</TD>
            <TD className="whitespace-nowrap text-muted">{formatDate(j.opened_at)}</TD>
            <TD numeric className="whitespace-nowrap">{formatINR(j.total)}</TD>
          </TR>
        ))}
      </TBody>
    </Table>
  );
}

const COLUMN_DOT: Record<JobStatus, string> = {
  received: "bg-neutral",
  inspection: "bg-info",
  in_progress: "bg-warning",
  waiting_parts: "bg-danger",
  completed: "bg-success",
  delivered: "bg-earth",
};

function Board({ jobs, counts }: { jobs: JobListRow[]; counts: Record<JobStatus, number> & { all: number } }) {
  return (
    <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-3 2xl:grid 2xl:grid-cols-6 2xl:overflow-visible">
      {JOB_STATUSES.map((s) => {
        const col = jobs.filter((j) => j.status === s);
        return (
          <section key={s} aria-label={`${STATUS_LABELS[s]} jobs`} className="flex w-64 shrink-0 flex-col rounded-xl border border-line bg-surface-2 2xl:w-auto">
            <header className="flex items-center justify-between gap-2 border-b border-line-soft px-3 py-2.5">
              <div className="flex items-center gap-2">
                <span aria-hidden className={cn("size-2 rounded-full", COLUMN_DOT[s])} />
                <h2 className="text-body font-semibold text-ink">{STATUS_LABELS[s]}</h2>
              </div>
              <span className="rounded-full bg-surface px-1.5 text-[11px] leading-[18px] text-muted tabular-nums ring-1 ring-line">{counts[s]}</span>
            </header>
            <ul className="flex flex-col gap-2 p-2">
              {col.length === 0 && <li className="rounded-lg border border-dashed border-line-strong px-3 py-6 text-center text-small text-faint">No jobs</li>}
              {col.slice(0, 15).map((j) => (
                <li key={j.id}>
                  <Link
                    href={`/service/jobs/${j.id}`}
                    className="block rounded-lg border border-line bg-surface p-3 shadow-xs transition-[box-shadow,border-color] duration-150 hover:border-line-strong hover:shadow-md focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand-500/35"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="whitespace-nowrap text-body font-semibold text-ink">{j.job_no}</span>
                      {j.type !== "paid" && <Badge className="shrink-0" tone={j.type === "warranty" ? "green" : "blue"} size="sm">{j.type === "warranty" ? "Warranty" : "Free"}</Badge>}
                    </div>
                    <p className="mt-1 text-body text-stone-700">{j.customer_name}</p>
                    <p className="truncate text-small text-muted">{j.machine ?? "Machine not recorded"}</p>
                    <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-line-soft pt-2 text-small text-muted">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <Wrench size={12} className="shrink-0" aria-hidden />
                        <span className="truncate" title={j.technician_name ?? undefined}>{(j.technician_name ?? "Unassigned").split(" ")[0]}</span>
                      </span>
                      <span className="shrink-0">{formatDate(j.opened_at)}</span>
                    </div>
                  </Link>
                </li>
              ))}
              {col.length > 15 && <li className="text-center text-small text-muted">+{col.length - 15} more (use the list view)</li>}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
