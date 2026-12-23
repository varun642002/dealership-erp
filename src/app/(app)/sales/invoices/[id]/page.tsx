import Link from "next/link";
import { notFound } from "next/navigation";
import { Receipt, ShieldCheck } from "lucide-react";
import { Alert, Card, DescriptionList, EmptyState, PageHeader, ProgressBar, StatusBadge, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { ActionButton } from "@/components/sales/ActionButton";
import { modeLabel } from "@/components/sales/badges";
import { DeliverButton } from "@/components/sales/DeliverButton";
import { DealerHeader, ItemsTable, MetaLine, PartyBox, TotalsBox } from "@/components/sales/DocParts";
import { RecordPaymentButton } from "@/components/sales/PaymentForm";
import { PrintButton, PrintStyles } from "@/components/sales/PrintTools";
import { DocTimeline, PartyHeader, type TimelineStep } from "@/components/sales/RecordParts";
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
  const delivered = inv.delivery_status === "delivered";
  const paidPct = inv.total > 0 ? Math.round((inv.paid / inv.total) * 100) : 0;
  const machines = inv.items.filter((i) => i.machine_unit_id);

  const steps: TimelineStep[] = [
    inv.quotation_no && inv.quotation_id
      ? { label: "Quotation", note: inv.quotation_no, state: "done", href: `/sales/quotations/${inv.quotation_id}` }
      : { label: "Quotation", note: "Not used", state: "skipped" },
    inv.order_no && inv.sales_order_id
      ? { label: "Sales order", note: inv.order_no, state: "done", href: `/sales/orders/${inv.sales_order_id}` }
      : { label: "Sales order", note: "Not used", state: "skipped" },
    cancelled ? { label: "Invoice", note: "Cancelled", state: "failed" } : { label: "Invoice", note: formatDate(inv.date), state: "done" },
    cancelled
      ? { label: "Paid", state: "skipped" }
      : { label: "Paid", note: inv.status === "paid" ? "Fully paid" : inv.status === "partial" ? `${paidPct}% collected` : "Awaiting payment", state: inv.status === "paid" ? "done" : "current" },
    cancelled
      ? { label: "Delivered", state: "skipped" }
      : {
          label: "Delivered",
          note: delivered ? formatDate(inv.delivery_date) : inv.delivery_status === "scheduled" ? "Scheduled" : "Pending",
          state: delivered ? "done" : inv.status === "paid" ? "current" : "todo",
        },
  ];

  const paymentsTable = (
    <Table>
      <THead>
        <tr>
          <TH>Date</TH>
          <TH>Mode</TH>
          <TH>Reference</TH>
          <TH>Received by</TH>
          <TH numeric>Amount</TH>
        </tr>
      </THead>
      <TBody>
        {inv.payments.map((p) => (
          <TR key={p.id}>
            <TD className="whitespace-nowrap">{formatDate(p.date)}</TD>
            <TD>{modeLabel(p.mode)}</TD>
            <TD>{p.ref_no || "-"}</TD>
            <TD>{p.received_by_name || "-"}</TD>
            <TD numeric className="font-medium">{formatINR(p.amount)}</TD>
          </TR>
        ))}
      </TBody>
    </Table>
  );

  return (
    <>
      <PrintStyles />
      <div className="print:hidden">
        <PageHeader
          backHref="/sales/invoices"
          backLabel="Invoices"
          icon={<Receipt />}
          title={inv.no}
          badges={
            <>
              <StatusBadge status={inv.status} />
              <StatusBadge status={inv.delivery_status} label={`Delivery ${inv.delivery_status}`} />
            </>
          }
          description={`Tax invoice dated ${formatDate(inv.date)}${inv.created_by_name ? `, created by ${inv.created_by_name}` : ""}.`}
          actions={
            <>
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
            </>
          }
        />

        {str(sp.created) && (
          <Alert tone="success" className="mb-4">
            Invoice {inv.no} created. Stock has been updated.
          </Alert>
        )}
        {cancelled && (
          <Alert tone="danger" className="mb-4">
            This invoice is cancelled. Stock was returned to inventory.
          </Alert>
        )}

        <Card padding="md" className="mb-5">
          <PartyHeader
            name={inv.customer_name}
            href={`/sales/invoices?customer=${inv.customer_id}`}
            sub={[inv.customer_phone, [inv.customer_village, inv.customer_district].filter(Boolean).join(", ")].filter(Boolean).join(" | ")}
            facts={[
              { label: "Invoice total", value: formatINR(inv.total) },
              { label: "Paid", value: formatINR(inv.paid), tone: inv.paid > 0 ? "success" : undefined },
              { label: "Balance due", value: cancelled ? "-" : formatINR(inv.balance), tone: !cancelled && inv.balance > 0 ? "danger" : undefined },
            ]}
          />
        </Card>
        <Card title="Progress" className="mb-5">
          <DocTimeline steps={steps} label="Invoice progress" />
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px] print:block">
        <div className="min-w-0 space-y-5">
          <div className="print-doc relative mx-auto max-w-4xl rounded-xl border border-line bg-white p-6 shadow-md ring-1 ring-black/[0.02] sm:p-8">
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
            <div className="my-5 grid gap-4 sm:grid-cols-2">
              <PartyBox heading="Bill to" customer={inv} />
              <div className="rounded-lg border border-line-soft bg-surface-2 p-3 text-xs text-stone-600">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">Status</p>
                <p className="mt-1">Payment: <span className="font-medium capitalize text-ink">{inv.status}</span> | Delivery: <span className="font-medium capitalize text-ink">{inv.delivery_status}</span>{inv.delivery_date ? ` (${formatDate(inv.delivery_date)})` : ""}</p>
                <p className="mt-1">Sale type: <span className="font-medium capitalize text-ink">{inv.sale_type}</span></p>
                {inv.sale_type === "finance" && (
                  <p className="mt-1">Finance: {inv.finance_provider ?? "-"} | Loan {formatINR(inv.loan_amount)}</p>
                )}
                {inv.subsidy_scheme || inv.subsidy_amount > 0 ? (
                  <p className="mt-1">Subsidy: {inv.subsidy_scheme ?? "-"} | {formatINR(inv.subsidy_amount)}</p>
                ) : null}
              </div>
            </div>

            <ItemsTable items={inv.items} isIgst={isIgst} />

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <p className="text-xs leading-relaxed text-stone-600">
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

            <div className="mt-6 hidden print:block">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-stone-500">Payments</p>
              {inv.payments.length === 0 ? <p className="text-xs text-stone-500">No payments recorded yet.</p> : paymentsTable}
            </div>

            <div className="mt-8 grid gap-6 border-t border-stone-200 pt-3 text-[11px] text-stone-500 sm:grid-cols-2">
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

          <Card
            title="Payments"
            description={inv.payments.length ? `${inv.payments.length} ${inv.payments.length === 1 ? "receipt" : "receipts"} recorded` : undefined}
            padding="none"
            className="print:hidden"
          >
            {inv.payments.length === 0 ? (
              <EmptyState
                compact
                title="No payments recorded yet"
                description={cancelled ? "This invoice was cancelled before any payment." : "Receipts you record against this invoice are listed here."}
                action={
                  canPay ? (
                    <RecordPaymentButton
                      invoices={[{ id: inv.id, no: inv.no, customer_name: inv.customer_name, balance: inv.balance }]}
                      today={today}
                    />
                  ) : undefined
                }
              />
            ) : (
              paymentsTable
            )}
          </Card>
        </div>

        <div className="space-y-5 print:hidden">
          <Card title="Payment summary">
            <DescriptionList
              columns={1}
              items={[
                { label: "Invoice total", value: <span className="tabular-nums">{formatINR(inv.total)}</span> },
                { label: "Collected", value: <span className="tabular-nums">{formatINR(inv.paid)}</span> },
                { label: "Balance due", value: cancelled ? null : <span className="font-semibold tabular-nums">{formatINR(inv.balance)}</span> },
              ]}
            />
            {!cancelled && (
              <div className="mt-4">
                <ProgressBar value={inv.paid} max={inv.total} tone={inv.status === "paid" ? "success" : inv.status === "partial" ? "info" : "warning"} label={`${paidPct}% paid`} />
                <p className="mt-1.5 text-label text-muted tabular-nums">{paidPct}% collected</p>
              </div>
            )}
          </Card>

          <Card title="Sale details">
            <DescriptionList
              columns={1}
              items={[
                { label: "Sale type", value: <span className="capitalize">{inv.sale_type}</span> },
                ...(inv.sale_type === "finance"
                  ? [
                      { label: "Finance provider", value: inv.finance_provider },
                      { label: "Loan amount", value: <span className="tabular-nums">{formatINR(inv.loan_amount)}</span> },
                    ]
                  : []),
                ...(inv.subsidy_scheme || inv.subsidy_amount > 0
                  ? [
                      { label: "Subsidy scheme", value: inv.subsidy_scheme },
                      { label: "Subsidy amount", value: <span className="tabular-nums">{formatINR(inv.subsidy_amount)}</span> },
                    ]
                  : []),
                { label: "Tax", value: isIgst ? "IGST (inter-state)" : "CGST and SGST (intra-state)" },
              ]}
            />
          </Card>

          {hasMachines && !cancelled && (
            <Card title="Warranty" actions={<ShieldCheck size={16} className="text-brand-600" aria-hidden />}>
              {delivered ? (
                <div className="space-y-3">
                  <Alert tone="success">Warranty has started from the delivery date, {formatDate(inv.delivery_date)}.</Alert>
                  <ul className="space-y-2 text-small">
                    {machines.map((m) => (
                      <li key={m.id} className="flex flex-wrap justify-between gap-x-3">
                        <span className="text-ink">{m.chassis_no || m.description}</span>
                        <span className="text-muted tabular-nums">{m.warranty_end ? `until ${formatDate(m.warranty_end)}` : "no warranty dates"}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-body text-muted">Warranty on the machines starts when you mark this invoice as delivered.</p>
              )}
            </Card>
          )}

          {(inv.quotation_no || inv.order_no) && (
            <Card title="Linked documents">
              <ul className="space-y-2 text-body">
                {inv.quotation_no && inv.quotation_id && (
                  <li className="flex justify-between gap-3">
                    <span className="text-muted">Quotation</span>
                    <Link href={`/sales/quotations/${inv.quotation_id}`} className="font-medium text-brand-700 hover:underline">{inv.quotation_no}</Link>
                  </li>
                )}
                {inv.order_no && inv.sales_order_id && (
                  <li className="flex justify-between gap-3">
                    <span className="text-muted">Sales order</span>
                    <Link href={`/sales/orders/${inv.sales_order_id}`} className="font-medium text-brand-700 hover:underline">{inv.order_no}</Link>
                  </li>
                )}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
