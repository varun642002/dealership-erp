import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Pencil } from "lucide-react";
import { ButtonLink, buttonClass } from "@/components/ui";
import { ActionButton } from "@/components/sales/ActionButton";
import { QuotationBadge } from "@/components/sales/badges";
import { DealerHeader, ItemsTable, MetaLine, PartyBox, TotalsBox } from "@/components/sales/DocParts";
import { PrintButton, PrintStyles } from "@/components/sales/PrintTools";
import { requirePerm } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { amountInWords } from "@/lib/money";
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

  return (
    <>
      <PrintStyles />
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3 print:hidden">
        <Link href="/sales/quotations" className="inline-flex items-center gap-1 text-sm text-stone-600 hover:text-stone-900">
          <ArrowLeft size={14} /> Quotations
        </Link>
        <div className="flex flex-wrap items-start gap-2">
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
            <Link href={`/sales/orders/${q.order.id}`} className={buttonClass("secondary")}>View order {q.order.no}</Link>
          )}
          <PrintButton />
        </div>
      </div>

      {str(sp.saved) && (
        <p className="mb-4 rounded-lg bg-brand-50 px-4 py-3 text-sm text-brand-800 print:hidden">Quotation saved.</p>
      )}

      <div className="print-doc mx-auto max-w-4xl rounded-xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
        <DealerHeader
          dealer={dealer}
          title="QUOTATION"
          right={
            <div className="mt-1 space-y-0.5">
              <MetaLine label="Quotation no." value={q.no} />
              <MetaLine label="Date" value={formatDate(q.date)} />
              {q.valid_until && <MetaLine label="Valid until" value={formatDate(q.valid_until)} />}
              <p className="pt-1 print:hidden"><QuotationBadge status={q.status} validUntil={q.valid_until} /></p>
            </div>
          }
        />
        <div className="my-4 grid gap-4 sm:grid-cols-2">
          <PartyBox heading="Quotation for" customer={q} />
          <div className="rounded-lg bg-stone-50 p-3 text-xs text-stone-600">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">Tax treatment</p>
            <p className="mt-1">{q.is_igst ? "Inter-state supply: IGST applies." : "Intra-state supply: CGST + SGST apply."}</p>
            {q.created_by_name && <p className="mt-1">Prepared by {q.created_by_name}</p>}
          </div>
        </div>
        <ItemsTable items={q.items} isIgst={q.is_igst === 1} />
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <p className="text-xs text-stone-600">
            <span className="font-semibold text-stone-800">Amount in words: </span>
            {amountInWords(q.total)}
          </p>
          <TotalsBox doc={q} />
        </div>
        <div className="mt-6 border-t border-stone-200 pt-3 text-[11px] text-stone-500">
          <p>Prices are exclusive of GST unless shown. This quotation is valid until {q.valid_until ? formatDate(q.valid_until) : "further notice"} and is subject to stock availability.</p>
          <p className="mt-6 text-right text-xs text-stone-700">For {dealer.name}</p>
        </div>
      </div>
    </>
  );
}
