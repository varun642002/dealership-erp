import { notFound } from "next/navigation";
import { PrintButton } from "@/components/service/PrintButton";
import { ButtonLink } from "@/components/ui";
import { requirePerm } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { amountInWords, formatINR } from "@/lib/money";
import { STATUS_LABELS, TYPE_LABELS } from "@/lib/service/constants";
import { getJobDetail } from "@/lib/service/queries";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Print job card" };

type SP = Record<string, string | string[] | undefined>;

const PRINT_CSS = `
@media print {
  aside, header, nav, .no-print { display: none !important; }
  main { padding: 0 !important; }
  body { background: #fff !important; }
  .print-sheet { box-shadow: none !important; border: 0 !important; padding: 0 !important; max-width: none !important; }
}
`;

export default async function PrintJobPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  await requirePerm("service.view");
  const { id } = await params;
  const sp = await searchParams;
  const jobId = Number(id);
  if (!Number.isInteger(jobId) || jobId <= 0) notFound();
  const db = getDb();
  const d = getJobDetail(db, jobId);
  if (!d) notFound();
  const s = getSettings(db);
  const { job, customer, machine, technician, parts, partsTotal, warranty } = d;
  const bill = (Array.isArray(sp.doc) ? sp.doc[0] : sp.doc) === "bill";
  const total = job.labour + partsTotal;
  const covered = job.type === "warranty";
  const provisional = job.status !== "completed" && job.status !== "delivered";

  return (
    <>
      <style>{PRINT_CSS}</style>
      <div className="no-print mb-4 flex flex-wrap gap-2">
        <ButtonLink href={`/service/jobs/${job.id}`} variant="secondary">
          Back to job
        </ButtonLink>
        <ButtonLink href={`/service/jobs/${job.id}/print`} variant={bill ? "secondary" : "primary"}>
          Job card
        </ButtonLink>
        <ButtonLink href={`/service/jobs/${job.id}/print?doc=bill`} variant={bill ? "primary" : "secondary"}>
          Service bill
        </ButtonLink>
        <PrintButton />
      </div>

      <div className="print-sheet mx-auto max-w-3xl rounded-xl border border-stone-200 bg-white p-8 text-sm text-stone-800 shadow-sm">
        <div className="flex items-start justify-between gap-4 border-b border-stone-300 pb-4">
          <div>
            <h1 className="text-xl font-bold text-stone-900">{s.dealer_name || "Dealership"}</h1>
            {s.dealer_address && <p className="mt-1 max-w-sm text-xs text-stone-600">{s.dealer_address}</p>}
            <p className="mt-1 text-xs text-stone-600">
              {[s.dealer_phone && `Ph: ${s.dealer_phone}`, s.dealer_gstin && `GSTIN: ${s.dealer_gstin}`].filter(Boolean).join("  |  ")}
            </p>
          </div>
          <div className="text-right">
            <p className="text-base font-bold uppercase tracking-wide text-stone-900">{bill ? "Service bill" : "Service job card"}</p>
            <p className="mt-1 font-semibold">{job.job_no}</p>
            <p className="text-xs text-stone-600">Date: {formatDate(bill ? (job.completed_at ?? job.opened_at) : job.opened_at)}</p>
            {bill && provisional && <p className="mt-1 text-xs font-semibold text-red-700">PROVISIONAL - job not yet completed</p>}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-6 border-b border-stone-200 py-4">
          <div>
            <p className="text-xs uppercase tracking-wide text-stone-500">Customer</p>
            <p className="font-semibold">{customer.name}</p>
            <p>{customer.phone}</p>
            <p className="text-stone-600">{[customer.village, customer.district, customer.state].filter(Boolean).join(", ")}</p>
            {customer.gstin && <p className="text-xs text-stone-600">GSTIN: {customer.gstin}</p>}
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-stone-500">Machine</p>
            {machine ? (
              <>
                <p className="font-semibold">{machine.product_name}</p>
                <p>Chassis: {machine.chassis_no}</p>
                {machine.engine_no && <p>Engine: {machine.engine_no}</p>}
                {job.registration_no && <p>Reg. no.: {job.registration_no}</p>}
              </>
            ) : (
              <p className="font-semibold">{job.registration_no ?? "Not specified"}</p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-4 gap-4 border-b border-stone-200 py-4 text-xs">
          <Meta label="Job type" value={TYPE_LABELS[job.type]} />
          <Meta label="Status" value={STATUS_LABELS[job.status]} />
          <Meta label="Technician" value={technician?.name ?? "Unassigned"} />
          <Meta label="Warranty" value={warranty ? `Until ${formatDate(warranty.end)}` : "-"} />
        </div>

        {!bill && (
          <div className="space-y-4 py-4">
            <div>
              <p className="text-xs uppercase tracking-wide text-stone-500">Problem reported</p>
              <p className="whitespace-pre-wrap">{job.complaint}</p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-stone-500">Inspection details</p>
              <p className="min-h-16 whitespace-pre-wrap">{job.inspection_details || ""}</p>
            </div>
          </div>
        )}

        <table className="mt-2 w-full text-left">
          <thead>
            <tr className="border-y border-stone-300 text-xs uppercase tracking-wide text-stone-500">
              <th className="py-2">Description</th>
              <th className="py-2 text-right">Qty</th>
              <th className="py-2 text-right">Rate</th>
              <th className="py-2 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {parts.map((p) => (
              <tr key={p.id} className="border-b border-stone-100">
                <td className="py-2">{p.name}</td>
                <td className="py-2 text-right">{p.qty}</td>
                <td className="py-2 text-right">{covered ? "Warranty" : formatINR(p.price)}</td>
                <td className="py-2 text-right">{formatINR(p.qty * p.price)}</td>
              </tr>
            ))}
            {parts.length === 0 && (
              <tr>
                <td colSpan={4} className="py-3 text-center text-stone-500">
                  No parts used
                </td>
              </tr>
            )}
            <tr className="border-b border-stone-100">
              <td className="py-2">Labour charges</td>
              <td className="py-2 text-right">-</td>
              <td className="py-2 text-right">-</td>
              <td className="py-2 text-right">{formatINR(job.labour)}</td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={3} className="pt-3 text-right text-base font-bold">
                Total
              </td>
              <td className="pt-3 text-right text-base font-bold">{formatINR(total)}</td>
            </tr>
          </tfoot>
        </table>
        <p className="mt-2 text-xs text-stone-500">
          {covered ? "Covered under warranty - no charges." : "Parts at selling price. Amounts are inclusive of applicable GST."}
        </p>
        {bill && <p className="mt-1 text-xs text-stone-600">Amount in words: {amountInWords(total)}</p>}

        <div className="mt-12 grid grid-cols-2 gap-8 text-xs text-stone-600">
          <div className="border-t border-stone-400 pt-1">Customer signature</div>
          <div className="border-t border-stone-400 pt-1 text-right">Authorised signatory</div>
        </div>
      </div>
    </>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="uppercase tracking-wide text-stone-500">{label}</p>
      <p className="font-semibold text-stone-800">{value}</p>
    </div>
  );
}
