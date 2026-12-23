import Link from "next/link";
import { Plus } from "lucide-react";
import { JobStatusBadge, JobTypeBadge } from "@/components/service/badges";
import { Badge, ButtonLink, Card, EmptyRow, Input, Select, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { buttonClass } from "@/components/ui/Button";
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
      <PageTop canManage={can(user.role, "service.manage")} />

      <div className="mb-4 flex flex-wrap gap-2">
        <Link href={href({ status: "" })} className={tab(status === "" && view === "list")}>
          All <span className="ml-1 text-xs opacity-80">{counts.all}</span>
        </Link>
        {JOB_STATUSES.map((s) => (
          <Link key={s} href={href({ status: s, view: "" })} className={tab(status === s && view === "list")}>
            {STATUS_LABELS[s]} <span className="ml-1 text-xs opacity-80">{counts[s]}</span>
          </Link>
        ))}
      </div>

      <Card className="mb-4 p-4">
        <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6" action="/service/jobs">
          {view === "board" && <input type="hidden" name="view" value="board" />}
          {status && view === "list" && <input type="hidden" name="status" value={status} />}
          <Input name="q" defaultValue={q} placeholder="Search job no., customer, phone, machine" className="lg:col-span-2" aria-label="Search" />
          <Select name="tech" defaultValue={tech ? String(tech) : ""} aria-label="Technician">
            <option value="">All technicians</option>
            {technicians.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>
          <Input name="from" type="date" defaultValue={from} aria-label="Opened from" />
          <Input name="to" type="date" defaultValue={to} aria-label="Opened to" />
          <div className="flex gap-2">
            <button type="submit" className={buttonClass("primary", "md", "flex-1")}>
              Filter
            </button>
            <Link href={view === "board" ? "/service/jobs?view=board" : "/service/jobs"} className={buttonClass("secondary", "md")}>
              Reset
            </Link>
          </div>
        </form>
        <div className="mt-3 flex gap-2 text-sm">
          <Link href={href({ view: "" })} className={tab(view === "list", true)}>
            List
          </Link>
          <Link href={href({ view: "board", status: "" })} className={tab(view === "board", true)}>
            Board
          </Link>
        </div>
      </Card>

      {view === "board" ? <Board jobs={jobs} /> : <JobTable jobs={jobs} />}
    </>
  );
}

function tab(active: boolean, small = false) {
  return cn(
    "rounded-full border px-3 py-1.5 font-medium transition-colors",
    small ? "text-xs" : "text-sm",
    active ? "border-brand-600 bg-brand-600 text-white" : "border-stone-300 bg-white text-stone-700 hover:bg-stone-50",
  );
}

function PageTop({ canManage }: { canManage: boolean }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold text-stone-900 sm:text-2xl">Job cards</h1>
        <p className="mt-1 text-sm text-stone-500">Service jobs from reception to delivery.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <ButtonLink href="/service/due" variant="secondary">
          Service due
        </ButtonLink>
        <ButtonLink href="/service/warranties" variant="secondary">
          Warranties
        </ButtonLink>
        {canManage && (
          <ButtonLink href="/service/jobs/new">
            <Plus size={16} /> New job card
          </ButtonLink>
        )}
      </div>
    </div>
  );
}

function JobTable({ jobs }: { jobs: JobListRow[] }) {
  return (
    <Card>
      <Table>
        <THead>
          <TR>
            <TH>Job no.</TH>
            <TH>Customer</TH>
            <TH>Machine</TH>
            <TH>Type</TH>
            <TH>Status</TH>
            <TH>Technician</TH>
            <TH>Opened</TH>
            <TH className="text-right">Total</TH>
          </TR>
        </THead>
        <TBody>
          {jobs.length === 0 && <EmptyRow cols={8}>No job cards match these filters.</EmptyRow>}
          {jobs.map((j) => (
            <TR key={j.id}>
              <TD>
                <Link href={`/service/jobs/${j.id}`} className="font-medium text-brand-700 hover:underline">
                  {j.job_no}
                </Link>
              </TD>
              <TD>
                <div className="font-medium text-stone-900">{j.customer_name}</div>
                <div className="text-xs text-stone-500">{j.customer_phone}</div>
              </TD>
              <TD className="max-w-[16rem] truncate text-stone-600" title={j.machine ?? ""}>
                {j.machine ?? "-"}
              </TD>
              <TD>
                <JobTypeBadge type={j.type} />
              </TD>
              <TD>
                <JobStatusBadge status={j.status} />
              </TD>
              <TD className="text-stone-600">{j.technician_name ?? <span className="text-stone-400">Unassigned</span>}</TD>
              <TD className="whitespace-nowrap text-stone-500">{formatDate(j.opened_at)}</TD>
              <TD className="text-right whitespace-nowrap">{formatINR(j.total)}</TD>
            </TR>
          ))}
        </TBody>
      </Table>
    </Card>
  );
}

function Board({ jobs }: { jobs: JobListRow[] }) {
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {JOB_STATUSES.map((s) => {
        const col = jobs.filter((j) => j.status === s);
        return (
          <div key={s} className="rounded-xl border border-stone-200 bg-stone-50/60 p-3">
            <div className="mb-3 flex items-center justify-between">
              <JobStatusBadge status={s} />
              <span className="text-xs font-medium text-stone-500">{col.length}</span>
            </div>
            <div className="space-y-2">
              {col.length === 0 && <p className="py-4 text-center text-xs text-stone-400">Empty</p>}
              {col.slice(0, 15).map((j) => (
                <Link key={j.id} href={`/service/jobs/${j.id}`} className="block rounded-lg border border-stone-200 bg-white p-3 shadow-sm hover:border-brand-400">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-stone-900">{j.job_no}</span>
                    {j.type !== "paid" && <Badge tone={j.type === "warranty" ? "green" : "blue"}>{j.type === "warranty" ? "Warranty" : "Free"}</Badge>}
                  </div>
                  <p className="mt-1 text-sm text-stone-700">{j.customer_name}</p>
                  <p className="truncate text-xs text-stone-500">{j.machine ?? "-"}</p>
                  <p className="mt-1 text-xs text-stone-400">
                    {j.technician_name ?? "Unassigned"} - {formatDate(j.opened_at)}
                  </p>
                </Link>
              ))}
              {col.length > 15 && <p className="text-center text-xs text-stone-500">+{col.length - 15} more (use the list view)</p>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
