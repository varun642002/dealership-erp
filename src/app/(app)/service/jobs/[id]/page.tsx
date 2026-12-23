import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, Printer } from "lucide-react";
import { JobStatusBadge, JobTypeBadge, WarrantyBadge } from "@/components/service/badges";
import { AddPartForm, InspectionForm, LabourForm, RemovePartButton, StatusForm, TechnicianForm } from "@/components/service/JobControls";
import { Avatar, Badge, ButtonLink, Card, DescriptionList, EmptyRow, PageHeader, Table, TableCard, TBody, TD, TH, THead, TR } from "@/components/ui";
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

  const machineName = machine?.product_name ?? job.registration_no ?? "Machine not specified";

  return (
    <>
      <PageHeader
        backHref="/service/jobs"
        backLabel="All job cards"
        title={job.job_no}
        description={`${customer.name} - ${machineName} - opened ${formatDateTime(job.opened_at)}`}
        badges={
          <>
            <JobStatusBadge status={job.status} />
            <JobTypeBadge type={job.type} />
            {warranty && <WarrantyBadge end={warranty.end} />}
          </>
        }
        actions={
          <>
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

      <Card className="mb-5" title="Progress" description={`Currently ${STATUS_LABELS[job.status].toLowerCase()}`}>
        <div className="-mx-1 overflow-x-auto px-1 pb-1">
          <ol className="flex min-w-[40rem] items-start">
            {JOB_STATUSES.map((s, i) => {
              const done = i < stepIndex || (i === stepIndex && (s === "delivered" || s === "completed"));
              const current = i === stepIndex;
              return (
                <li key={s} className="relative flex-1 text-center" aria-current={current ? "step" : undefined}>
                  {i > 0 && <span aria-hidden className={cn("absolute left-[-50%] top-[13px] h-0.5 w-full", i <= stepIndex ? "bg-brand-600" : "bg-line")} />}
                  <span
                    className={cn(
                      "relative z-10 mx-auto flex size-7 items-center justify-center rounded-full border-2 text-label font-semibold",
                      done ? "border-brand-600 bg-brand-600 text-white" : current ? "border-brand-600 bg-surface text-brand-700 ring-4 ring-brand-100" : "border-line-strong bg-surface text-faint",
                    )}
                  >
                    {done ? <Check size={14} strokeWidth={3} /> : i + 1}
                  </span>
                  <span className={cn("mt-2 block text-body", current ? "font-semibold text-ink" : "text-stone-600")}>{STATUS_LABELS[s]}</span>
                  <span className="block min-h-4 text-label text-faint">{reached[s] && i <= stepIndex ? formatDateTime(reached[s]) : ""}</span>
                </li>
              );
            })}
          </ol>
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card title="Customer and machine">
            <DescriptionList
              columns={2}
              items={[
                {
                  label: "Customer",
                  value: (
                    <div className="flex items-start gap-2.5">
                      <Avatar name={customer.name} size="sm" />
                      <div className="min-w-0">
                        <Link href={`/customers/${customer.id}`} className="font-medium text-brand-700 hover:underline">
                          {customer.name}
                        </Link>
                        <p className="text-stone-600">{customer.phone}</p>
                        <p className="text-small text-muted">{[customer.village, customer.district, customer.state].filter(Boolean).join(", ")}</p>
                      </div>
                    </div>
                  ),
                },
                {
                  label: "Machine",
                  value: machine ? (
                    <div>
                      <p className="font-medium text-ink">{machine.product_name}</p>
                      <p className="text-stone-600">Chassis: {machine.chassis_no}</p>
                      {machine.engine_no && <p className="text-stone-600">Engine: {machine.engine_no}</p>}
                      {job.registration_no && <p className="text-stone-600">Reg. no.: {job.registration_no}</p>}
                      {warranty && (
                        <p className="mt-1 text-small text-brand-700">
                          Warranty {formatDate(warranty.start)} to {formatDate(warranty.end)}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="font-medium text-ink">{job.registration_no ?? "Not specified"}</p>
                  ),
                },
                { label: "Problem reported", wide: true, value: <p className="whitespace-pre-wrap">{job.complaint}</p> },
              ]}
            />
          </Card>

          <Card title="Inspection details">
            {manage && editable ? (
              <InspectionForm jobId={job.id} defaultValue={job.inspection_details ?? ""} />
            ) : (
              <p className="whitespace-pre-wrap text-body text-stone-700">{job.inspection_details || "No inspection notes recorded."}</p>
            )}
          </Card>

          <TableCard
            toolbar={
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-section text-ink">Parts used</h2>
                <span className="text-small text-muted tabular-nums">{parts.length} item{parts.length === 1 ? "" : "s"}</span>
              </div>
            }
            footer={
              manage && editable ? (
                <div className="border-t border-line-soft p-4 sm:px-5">
                  <AddPartForm jobId={job.id} parts={spareParts} covered={covered} />
                </div>
              ) : !editable ? (
                <p className="border-t border-line-soft px-5 py-3 text-small text-muted">Parts are locked once the job is completed.</p>
              ) : undefined
            }
          >
            <Table>
              <THead>
                <TR>
                  <TH>Part</TH>
                  <TH numeric>Qty</TH>
                  <TH numeric>Price</TH>
                  <TH numeric>Amount</TH>
                  {manage && editable && <TH numeric />}
                </TR>
              </THead>
              <TBody>
                {parts.length === 0 && <EmptyRow cols={manage && editable ? 5 : 4} title="No parts used yet">Parts added to this job are deducted from stock.</EmptyRow>}
                {parts.map((p) => (
                  <TR key={p.id}>
                    <TD>
                      <span className="font-medium text-ink">{p.name}</span>
                      <span className="ml-2 text-small text-faint">{p.sku}</span>
                    </TD>
                    <TD numeric>{p.qty}</TD>
                    <TD numeric>{covered ? <Badge tone="green">Warranty</Badge> : formatINR(p.price)}</TD>
                    <TD numeric>{formatINR(p.qty * p.price)}</TD>
                    {manage && editable && (
                      <TD numeric>
                        <RemovePartButton jobId={job.id} partId={p.id} />
                      </TD>
                    )}
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableCard>
        </div>

        <div className="space-y-5">
          <Card title="Charges">
            <div className="space-y-2.5 text-body">
              <Row label="Labour" value={labourFree ? "No charge" : formatINR(job.labour)} />
              <Row label="Parts" value={covered ? "No charge" : formatINR(partsTotal)} />
              <div className="flex justify-between border-t border-line pt-3 text-section text-ink">
                <span>Total</span>
                <span className="tabular-nums">{formatINR(job.labour + partsTotal)}</span>
              </div>
              {warranty && (
                <p className="pt-1">
                  <WarrantyBadge end={warranty.end} />
                </p>
              )}
              <p className="text-small text-muted">
                {covered
                  ? "Covered under warranty: labour and parts are not billed."
                  : "Parts are at selling price. Amounts are inclusive of applicable GST."}
              </p>
            </div>
          </Card>

          {manage && (
            <Card title="Update status">
              <StatusForm jobId={job.id} next={next} />
            </Card>
          )}

          {manage && job.status !== "delivered" && (
            <Card title="Technician">
              <TechnicianForm jobId={job.id} current={job.technician_id} technicians={technicians} />
            </Card>
          )}
          {!manage && (
            <Card title="Technician">
              <p className="flex items-center gap-2.5 text-body text-stone-700">
                {technician && <Avatar name={technician.name} size="sm" />}
                {technician?.name ?? "Unassigned"}
              </p>
            </Card>
          )}

          {manage && editable && !labourFree && (
            <Card title="Labour">
              <LabourForm jobId={job.id} labour={job.labour} />
            </Card>
          )}

          <Card title="Activity">
            {events.length === 0 ? (
              <p className="text-body text-muted">No activity recorded.</p>
            ) : (
              <ol className="space-y-3.5 border-l border-line pl-4">
                {events.map((e) => (
                  <li key={e.id} className="relative text-body">
                    <span className="absolute -left-[21px] top-1.5 size-2 rounded-full bg-brand-500 ring-4 ring-surface" />
                    <p className="text-stone-800">{eventText(e)}</p>
                    <p className="text-small text-faint">
                      {formatDateTime(e.at)}
                      {e.user_name ? ` - ${e.user_name}` : ""}
                    </p>
                  </li>
                ))}
              </ol>
            )}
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
      <span className="tabular-nums">{value}</span>
    </div>
  );
}
