import { notFound } from "next/navigation";
import { FileText, Pencil } from "lucide-react";
import { Alert, ButtonLink, Card, DescriptionList, PageHeader } from "@/components/ui";
import { ActionButton } from "@/components/sales/ActionButton";
import { QuotationBadge } from "@/components/sales/badges";
import { DealerHeader, ItemsTable, MetaLine, PartyBox, TotalsBox } from "@/components/sales/DocParts";
import { PrintButton, PrintStyles } from "@/components/sales/PrintTools";
import { DocTimeline, PartyHeader, type TimelineStep } from "@/components/sales/RecordParts";
import { requirePerm } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { amountInWords, formatINR } from "@/lib/money";
import { can } from "@/lib/permissions";
import { getDealerProfile, getQuotationById } from "@/lib/sales";
import { paramId, str, type SP } from "@/lib/sales/params";
import { convertQuotation, setQuotationStatus } from "../../actions";

export const metadata = { title: "Quotation" };

export default async function QuotationDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const user = await requirePerm("sales.view");
  const id = paramId((await params).id);
  if (!id) notFound();
  const sp = await searchParams;
  const db = getDb();
  const q = getQuotationById(db, id);
  if (!q) notFound();
  const dealer = getDealerProfile(db);
  const canEdit = can(user.role, "sales.create");
  const open = q.status === "draft" || q.status === "sent";
  const canConvert = canEdit && (open || q.status === "accepted");
  const rejected = q.status === "rejected";
  const accepted = q.status === "accepted" || q.status === "converted";
  const converted = q.status === "converted";
  const expired = open && Boolean(q.valid_until) && (q.valid_until as string) < new Date().toISOString().slice(0, 10);

  const steps: TimelineStep[] = [
    { label: "Draft", note: formatDate(q.date), state: q.status === "draft" ? "current" : "done" },
    { label: "Sent", note: expired ? "Expired" : undefined, state: q.status === "draft" ? "todo" : q.status === "sent" ? "current" : "done" },
    rejected
      ? { label: "Accepted", note: "Rejected", state: "failed" }
      : { label: "Accepted", state: accepted ? "done" : "todo" },
    rejected
      ? { label: "Sales order", state: "skipped" }
      : q.order
        ? { label: "Sales order", note: q.order.no, state: converted ? "done" : "current", href: `/sales/orders/${q.order.id}` }
        : { label: "Sales order", state: q.status === "accepted" ? "current" : "todo" },
  ];

  return (
    <>
      <PrintStyles />
      <div className="print:hidden">
        <PageHeader
          backHref="/sales/quotations"
          backLabel="Quotations"
          icon={<FileText />}
          title={q.no}
          badges={<QuotationBadge status={q.status} validUntil={q.valid_until} />}
          description={`Quotation dated ${formatDate(q.date)}${q.created_by_name ? `, prepared by ${q.created_by_name}` : ""}.`}
          actions={
            <>
              {canEdit && q.status === "draft" && (
                <>
                  <ButtonLink href={`/sales/quotations/${q.id}/edit`} variant="secondary"><Pencil size={14} /> Edit</ButtonLink>
                  <ActionButton action={setQuotationStatus} fields={{ id: q.id, status: "sent" }} label="Mark as sent" />
                </>
              )}
              {canEdit && open && (
                <>
                  <ActionButton action={setQuotationStatus} fields={{ id: q.id, status: "accepted" }} label="Mark accepted" />
                  <ActionButton action={setQuotationStatus} fields={{ id: q.id, status: "rejected" }} label="Mark rejected" variant="ghost" confirm="Mark this quotation as rejected?" />
                </>
              )}
              {canConvert && (
                <ActionButton
                  action={convertQuotation}
                  fields={{ id: q.id }}
                  label="Convert to sales order"
                  variant="primary"
                  redirectBase="/sales/orders/"
                  confirm="Convert this quotation into a sales order?"
                />
              )}
              {q.order && (
                <ButtonLink href={`/sales/orders/${q.order.id}`} variant="secondary">View order {q.order.no}</ButtonLink>
              )}
              <PrintButton />
            </>
          }
        />

        {str(sp.saved) && (
          <Alert tone="success" className="mb-4">
            Quotation saved.
          </Alert>
        )}

        <Card padding="md" className="mb-5">
          <PartyHeader
            name={q.customer_name}
            href={`/sales/quotations?q=${encodeURIComponent(q.customer_name)}`}
            sub={[q.customer_phone, [q.customer_village, q.customer_district].filter(Boolean).join(", ")].filter(Boolean).join(" | ")}
            facts={[
              { label: "Quotation total", value: formatINR(q.total) },
              { label: "Valid until", value: q.valid_until ? formatDate(q.valid_until) : "No expiry", tone: expired ? "danger" : undefined },
              { label: "Tax", value: q.is_igst ? "IGST" : "CGST + SGST" },
            ]}
          />
        </Card>
        <Card title="Progress" className="mb-5">
          <DocTimeline steps={steps} label="Quotation progress" />
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px] print:block">
        <div className="print-doc relative mx-auto min-w-0 max-w-4xl rounded-xl border border-line bg-white p-6 shadow-md ring-1 ring-black/[0.02] sm:p-8 lg:mx-0 print:mx-auto">
          <DealerHeader
            dealer={dealer}
            title="QUOTATION"
            right={
              <div className="mt-1 space-y-0.5">
                <MetaLine label="Quotation no." value={q.no} />
                <MetaLine label="Date" value={formatDate(q.date)} />
                {q.valid_until && <MetaLine label="Valid until" value={formatDate(q.valid_until)} />}
              </div>
            }
          />
          <div className="my-5 grid gap-4 sm:grid-cols-2">
            <PartyBox heading="Quotation for" customer={q} />
            <div className="rounded-lg border border-line-soft bg-surface-2 p-3 text-xs text-stone-600">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">Tax treatment</p>
              <p className="mt-1">{q.is_igst ? "Inter-state supply: IGST applies." : "Intra-state supply: CGST + SGST apply."}</p>
              {q.created_by_name && <p className="mt-1">Prepared by {q.created_by_name}</p>}
            </div>
          </div>
          <ItemsTable items={q.items} isIgst={q.is_igst === 1} />
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <p className="text-xs leading-relaxed text-stone-600">
              <span className="font-semibold text-stone-800">Amount in words: </span>
              {amountInWords(q.total)}
            </p>
            <TotalsBox doc={q} />
          </div>
          <div className="mt-8 border-t border-stone-200 pt-3 text-[11px] text-stone-500">
            <p>Prices are exclusive of GST unless shown. This quotation is valid until {q.valid_until ? formatDate(q.valid_until) : "further notice"} and is subject to stock availability.</p>
            <p className="mt-6 text-right text-xs text-stone-700">For {dealer.name}</p>
          </div>
        </div>

        <div className="space-y-5 print:hidden">
          <Card title="Summary">
            <DescriptionList
              columns={1}
              items={[
                { label: "Taxable value", value: <span className="tabular-nums">{formatINR(q.taxable)}</span> },
                { label: q.is_igst ? "IGST" : "CGST + SGST", value: <span className="tabular-nums">{formatINR(q.is_igst ? q.igst : q.cgst + q.sgst)}</span> },
                { label: "Total", value: <span className="font-semibold tabular-nums">{formatINR(q.total)}</span> },
                { label: "Items", value: q.items.length },
              ]}
            />
          </Card>
          {open && !expired && canEdit && (
            <Alert tone="info" title="Next step">
              {q.status === "draft" ? "Mark the quotation as sent once the customer has it." : "Mark it accepted when the customer agrees, then convert it into a sales order."}
            </Alert>
          )}
          {expired && (
            <Alert tone="warning" title="Validity has passed">
              Prices may have changed. Check the rates before converting this quotation.
            </Alert>
          )}
        </div>
      </div>
    </>
  );
}
