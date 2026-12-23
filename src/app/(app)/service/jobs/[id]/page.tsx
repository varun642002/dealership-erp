import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, Printer } from "lucide-react";
import { JobStatusBadge, JobTypeBadge, WarrantyBadge } from "@/components/service/badges";
import { AddPartForm, InspectionForm, LabourForm, RemovePartButton, StatusForm, TechnicianForm } from "@/components/service/JobControls";
import { Badge, ButtonLink, Card, CardBody, CardHeader, EmptyRow, PageHeader, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { requirePerm } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { getDb } from "@/lib/db";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { can } from "@/lib/permissions";
import { isEditable, JOB_STATUSES, STATUS_LABELS, TRANSITIONS, type JobStatus } from "@/lib/service/constants";
import { getJobDetail, listSpareParts, listTechnicians, type TimelineEvent } from "@/lib/service/queries";

export const metadata = { title: "Job card" };

function eventText(e: TimelineEvent): string {
  const d = e.detail ?? {};
  switch (e.action) {
    case "service.create":
      return "Job card created";
    case "service.status": {
      const note = typeof d.note === "string" ? ` - ${d.note}` : "";
      return `Status: ${STATUS_LABELS[d.from as JobStatus] ?? d.from} to ${STATUS_LABELS[d.to as JobStatus] ?? d.to}${note}`;
    }
    case "service.inspection":
      return "Inspection notes updated";
    case "service.labour":
      return `Labour changed to ${formatINR(Number(d.to ?? 0))}`;
    case "service.assign":
      return "Technician assignment changed";
    case "service.part_add":
      return `Part added: ${String(d.product ?? "")} x ${String(d.qty ?? "")}`;
    case "service.part_remove":
      return "Part removed (stock restored)";
    default:
      return e.action;
  }
}

export default async function JobDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePerm("service.view");
  const { id } = await params;
  const jobId = Number(id);
  if (!Number.isInteger(jobId) || jobId <= 0) notFound();
  const db = getDb();
  const d = getJobDetail(db, jobId);
  if (!d) notFound();

  const { job, customer, machine, technician, parts, partsTotal, warranty, reached, events } = d;
  const manage = can(user.role, "service.manage");
  const editable = isEditable(job.status);
  const covered = job.type === "warranty";
  const labourFree = job.type === "warranty" || job.type === "free_service";
  const next = [...TRANSITIONS[job.status]];
  const stepIndex = JOB_STATUSES.indexOf(job.status);
  const spareParts = manage && editable ? listSpareParts(db) : [];
  const technicians = manage ? listTechnicians(db, job.technician_id) : [];

  return (
    <>
      <PageHeader
        title={job.job_no}
        description={`Opened ${formatDateTime(job.opened_at)}`}
        actions={
          <>
            <ButtonLink href="/service/jobs" variant="secondary">
              All jobs
            </ButtonLink>
            <ButtonLink href={`/service/jobs/${job.id}/print`} variant="secondary">
              <Printer size={16} /> Job card
            </ButtonLink>
            {(job.status === "completed" || job.status === "delivered") && (
              <ButtonLink href={`/service/jobs/${job.id}/print?doc=bill`}>
                <Printer size={16} /> Service bill
              </ButtonLink>
            )}
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <JobStatusBadge status={job.status} />
        <JobTypeBadge type={job.type} />
        {warranty && <WarrantyBadge end={warranty.end} />}
      </div>

      <Card className="mb-4">
        <CardBody>
          <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {JOB_STATUSES.map((s, i) => {
              const done = i < stepIndex || (i === stepIndex && (s === "delivered" || s === "completed"));
              const current = i === stepIndex;
              return (
                <li key={s} className="flex items-start gap-2">
                  <span
                    className={cn(
                      "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold",
                      done ? "border-brand-600 bg-brand-600 text-white" : current ? "border-brand-600 text-brand-700" : "border-stone-300 text-stone-400",
                    )}
                  >
                    {done ? <Check size={14} /> : i + 1}
                  </span>
                  <span>
                    <span className={cn("block text-sm", current ? "font-semibold text-stone-900" : "text-stone-600")}>{STATUS_LABELS[s]}</span>
                    <span className="block text-xs text-stone-400">{reached[s] && i <= stepIndex ? formatDateTime(reached[s]) : ""}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        </CardBody>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardHeader title="Customer and machine" />
            <CardBody className="grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <p className="text-xs uppercase tracking-wide text-stone-500">Customer</p>
                <Link href={`/customers/${customer.id}`} className="font-medium text-brand-700 hover:underline">
                  {customer.name}
                </Link>
                <p className="text-stone-600">{customer.phone}</p>
                <p className="text-stone-500">{[customer.village, customer.district, customer.state].filter(Boolean).join(", ")}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-stone-500">Machine</p>
                {machine ? (
                  <>
                    <p className="font-medium text-stone-900">{machine.product_name}</p>
                    <p className="text-stone-600">Chassis: {machine.chassis_no}</p>
                    {machine.engine_no && <p className="text-stone-600">Engine: {machine.engine_no}</p>}
                    {job.registration_no && <p className="text-stone-600">Reg. no.: {job.registration_no}</p>}
                  </>
                ) : (
                  <p className="font-medium text-stone-900">{job.registration_no ?? "Not specified"}</p>
                )}
                {warranty && (
                  <p className="mt-1 text-xs text-brand-700">
                    Warranty {formatDate(warranty.start)} to {formatDate(warranty.end)}
                  </p>
                )}
              </div>
              <div className="sm:col-span-2">
                <p className="text-xs uppercase tracking-wide text-stone-500">Problem reported</p>
                <p className="whitespace-pre-wrap text-stone-800">{job.complaint}</p>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Inspection details" />
            <CardBody>
              {manage && editable ? (
                <InspectionForm jobId={job.id} defaultValue={job.inspection_details ?? ""} />
              ) : (
                <p className="whitespace-pre-wrap text-sm text-stone-700">{job.inspection_details || "No inspection notes recorded."}</p>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Parts used" />
            <Table>
              <THead>
                <TR>
                  <TH>Part</TH>
                  <TH className="text-right">Qty</TH>
                  <TH className="text-right">Price</TH>
                  <TH className="text-right">Amount</TH>
                  {manage && editable && <TH className="text-right" />}
                </TR>
              </THead>
              <TBody>
                {parts.length === 0 && <EmptyRow cols={manage && editable ? 5 : 4}>No parts used yet.</EmptyRow>}
                {parts.map((p) => (
                  <TR key={p.id}>
                    <TD>
                      <span className="font-medium text-stone-900">{p.name}</span>
                      <span className="ml-2 text-xs text-stone-400">{p.sku}</span>
                    </TD>
                    <TD className="text-right">{p.qty}</TD>
                    <TD className="text-right">{covered ? <Badge tone="green">Warranty</Badge> : formatINR(p.price)}</TD>
                    <TD className="text-right">{formatINR(p.qty * p.price)}</TD>
                    {manage && editable && (
                      <TD className="text-right">
                        <RemovePartButton jobId={job.id} partId={p.id} />
                      </TD>
                    )}
                  </TR>
                ))}
              </TBody>
            </Table>
            {manage && editable && (
              <CardBody className="border-t border-stone-100">
                <AddPartForm jobId={job.id} parts={spareParts} covered={covered} />
              </CardBody>
            )}
            {!editable && <p className="border-t border-stone-100 px-5 py-3 text-xs text-stone-500">Parts are locked once the job is completed.</p>}
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Charges" />
            <CardBody className="space-y-2 text-sm">
              <Row label="Labour" value={labourFree ? "No charge" : formatINR(job.labour)} />
              <Row label="Parts" value={covered ? "No charge" : formatINR(partsTotal)} />
              <div className="flex justify-between border-t border-stone-200 pt-2 text-base font-semibold text-stone-900">
                <span>Total</span>
                <span>{formatINR(job.labour + partsTotal)}</span>
              </div>
              <p className="text-xs text-stone-500">
                {covered
                  ? "Covered under warranty: labour and parts are not billed."
                  : "Parts are at selling price. Amounts are inclusive of applicable GST."}
              </p>
            </CardBody>
          </Card>

          {manage && (
            <Card>
              <CardHeader title="Update status" />
              <CardBody>
                <StatusForm jobId={job.id} next={next} />
              </CardBody>
            </Card>
          )}

          {manage && job.status !== "delivered" && (
            <Card>
              <CardHeader title="Technician" />
              <CardBody>
                <TechnicianForm jobId={job.id} current={job.technician_id} technicians={technicians} />
              </CardBody>
            </Card>
          )}
          {!manage && (
            <Card>
              <CardHeader title="Technician" />
              <CardBody className="text-sm text-stone-700">{technician?.name ?? "Unassigned"}</CardBody>
            </Card>
          )}

          {manage && editable && !labourFree && (
            <Card>
              <CardHeader title="Labour" />
              <CardBody>
                <LabourForm jobId={job.id} labour={job.labour} />
              </CardBody>
            </Card>
          )}

          <Card>
            <CardHeader title="Activity" />
            <CardBody>
              {events.length === 0 ? (
                <p className="text-sm text-stone-500">No activity recorded.</p>
              ) : (
                <ol className="space-y-3 border-l border-stone-200 pl-4">
                  {events.map((e) => (
                    <li key={e.id} className="relative text-sm">
                      <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-brand-500" />
                      <p className="text-stone-800">{eventText(e)}</p>
                      <p className="text-xs text-stone-400">
                        {formatDateTime(e.at)}
                        {e.user_name ? ` - ${e.user_name}` : ""}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-stone-700">
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}
