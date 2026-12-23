import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { ActionButton } from "@/components/sales/ActionButton";
import { DeliveryBadge, InvoiceBadge, modeLabel } from "@/components/sales/badges";
import { DeliverButton } from "@/components/sales/DeliverButton";
import { DealerHeader, ItemsTable, MetaLine, PartyBox, TotalsBox } from "@/components/sales/DocParts";
import { RecordPaymentButton } from "@/components/sales/PaymentForm";
import { PrintButton, PrintStyles } from "@/components/sales/PrintTools";
import { requirePerm } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { formatDate, todayISO } from "@/lib/dates";
import { amountInWords, formatINR } from "@/lib/money";
import { can } from "@/lib/permissions";
import { getDealerProfile, getInvoiceById } from "@/lib/sales";
import { canCancelInvoice } from "@/lib/sales/calc";
import { paramId, str, type SP } from "@/lib/sales/params";
import { cancelInvoice } from "../../actions";

export const metadata = { title: "Invoice" };

export default async function InvoiceDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const user = await requirePerm("sales.view");
  const id = paramId((await params).id);
  if (!id) notFound();
  const sp = await searchParams;
  const db = getDb();
  const inv = getInvoiceById(db, id);
  if (!inv) notFound();
  const dealer = getDealerProfile(db);
  const today = todayISO();
  const cancelled = inv.status === "cancelled";
  const canPay = can(user.role, "payments.record") && !cancelled && inv.balance > 0;
  const canDeliver = can(user.role, "sales.create") && !cancelled && inv.delivery_status !== "delivered";
  const canCancel =
    can(user.role, "sales.create") && canCancelInvoice(user.role) && !cancelled && inv.paid === 0 && inv.delivery_status !== "delivered";
  const hasMachines = inv.items.some((i) => i.machine_unit_id);
  const isIgst = inv.is_igst === 1;

  return (
    <>
      <PrintStyles />
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3 print:hidden">
        <Link href="/sales/invoices" className="inline-flex items-center gap-1 text-sm text-stone-600 hover:text-stone-900">
          <ArrowLeft size={14} /> Invoices
        </Link>
        <div className="flex flex-wrap items-start gap-2">
          {canPay && (
            <RecordPaymentButton
              invoices={[{ id: inv.id, no: inv.no, customer_name: inv.customer_name, balance: inv.balance }]}
              today={today}
            />
          )}
          {canDeliver && <DeliverButton id={inv.id} today={today} hasMachines={hasMachines} />}
          {canCancel && (
            <ActionButton
              action={cancelInvoice}
              fields={{ id: inv.id }}
              label="Cancel invoice"
              variant="danger"
              confirm="Cancel this invoice? Stock and machines will be returned to inventory."
            />
          )}
          <PrintButton />
        </div>
      </div>

      {str(sp.created) && (
        <p className="mb-4 rounded-lg bg-brand-50 px-4 py-3 text-sm text-brand-800 print:hidden">
          Invoice {inv.no} created. Stock has been updated.
        </p>
      )}
      {cancelled && (
        <p className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700 print:hidden">This invoice is cancelled. Stock was returned to inventory.</p>
      )}

      <div className="print-doc relative mx-auto max-w-4xl rounded-xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
        {cancelled && (
          <p className="pointer-events-none absolute right-8 top-24 -rotate-12 rounded border-4 border-red-300 px-3 py-1 text-3xl font-bold uppercase text-red-300">
            Cancelled
          </p>
        )}
        <DealerHeader
          dealer={dealer}
          title="TAX INVOICE"
          right={
            <div className="mt-1 space-y-0.5">
              <MetaLine label="Invoice no." value={inv.no} />
              <MetaLine label="Date" value={formatDate(inv.date)} />
              {inv.order_no && <MetaLine label="Order" value={inv.order_no} />}
              {inv.quotation_no && <MetaLine label="Quotation" value={inv.quotation_no} />}
              <MetaLine label="Place of supply" value={inv.customer_state || dealer.state || "-"} />
            </div>
          }
        />
        <div className="my-4 grid gap-4 sm:grid-cols-2">
          <PartyBox heading="Bill to" customer={inv} />
          <div className="rounded-lg bg-stone-50 p-3 text-xs text-stone-600">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">Status</p>
            <div className="mt-1 flex flex-wrap items-center gap-2 print:hidden">
              <InvoiceBadge status={inv.status} />
              <DeliveryBadge status={inv.delivery_status} />
            </div>
            <p className="mt-1">Payment: <span className="font-medium capitalize text-stone-900">{inv.status}</span> | Delivery: <span className="font-medium capitalize text-stone-900">{inv.delivery_status}</span>{inv.delivery_date ? ` (${formatDate(inv.delivery_date)})` : ""}</p>
            <p className="mt-1">Sale type: <span className="font-medium capitalize text-stone-900">{inv.sale_type}</span></p>
            {inv.sale_type === "finance" && (
              <p className="mt-1">Finance: {inv.finance_provider ?? "-"} | Loan {formatINR(inv.loan_amount)}</p>
            )}
            {inv.subsidy_scheme || inv.subsidy_amount > 0 ? (
              <p className="mt-1">Subsidy: {inv.subsidy_scheme ?? "-"} | {formatINR(inv.subsidy_amount)}</p>
            ) : null}
          </div>
        </div>

        <ItemsTable items={inv.items} isIgst={isIgst} />

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <p className="text-xs text-stone-600">
            <span className="font-semibold text-stone-800">Amount in words: </span>
            {amountInWords(inv.total)}
          </p>
          <TotalsBox
            doc={inv}
            extra={
              cancelled
                ? []
                : [
                    { label: "Paid", value: formatINR(inv.paid) },
                    { label: "Balance due", value: formatINR(inv.balance), strong: inv.balance > 0 },
                  ]
            }
          />
        </div>

        <div className="mt-6">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-stone-500">Payments</p>
          {inv.payments.length === 0 ? (
            <p className="text-xs text-stone-500">No payments recorded yet.</p>
          ) : (
            <Table>
              <THead>
                <tr>
                  <TH>Date</TH>
                  <TH>Mode</TH>
                  <TH>Reference</TH>
                  <TH>Received by</TH>
                  <TH className="text-right">Amount</TH>
                </tr>
              </THead>
              <TBody>
                {inv.payments.map((p) => (
                  <TR key={p.id}>
                    <TD>{formatDate(p.date)}</TD>
                    <TD>{modeLabel(p.mode)}</TD>
                    <TD>{p.ref_no || "-"}</TD>
                    <TD>{p.received_by_name || "-"}</TD>
                    <TD className="text-right font-medium">{formatINR(p.amount)}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </div>

        <div className="mt-6 grid gap-6 border-t border-stone-200 pt-3 text-[11px] text-stone-500 sm:grid-cols-2">
          <div>
            <p className="font-semibold text-stone-700">Declaration</p>
            <p>We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct. Subject to local jurisdiction.</p>
            {dealer.gstin && <p className="mt-1">Dealer GSTIN: {dealer.gstin}</p>}
          </div>
          <div className="text-right">
            <p className="text-xs text-stone-700">For {dealer.name}</p>
            <p className="mt-8">Authorised signatory</p>
          </div>
        </div>
      </div>
    </>
  );
}
