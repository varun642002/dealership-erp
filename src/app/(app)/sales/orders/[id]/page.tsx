import { notFound } from "next/navigation";
import { ClipboardCheck } from "lucide-react";
import { Alert, ButtonLink, Card, DescriptionList, PageHeader } from "@/components/ui";
import { ActionButton } from "@/components/sales/ActionButton";
import { OrderBadge } from "@/components/sales/badges";
import { DealerHeader, ItemsTable, MetaLine, PartyBox, TotalsBox } from "@/components/sales/DocParts";
import { PrintButton, PrintStyles } from "@/components/sales/PrintTools";
import { DocTimeline, PartyHeader, type TimelineStep } from "@/components/sales/RecordParts";
import { requirePerm } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { can } from "@/lib/permissions";
import { getDealerProfile, getOrderById } from "@/lib/sales";
import { paramId } from "@/lib/sales/params";
import { cancelOrder, confirmOrder } from "../../actions";

export const metadata = { title: "Sales order" };

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePerm("sales.view");
  const id = paramId((await params).id);
  if (!id) notFound();
  const db = getDb();
  const o = getOrderById(db, id);
  if (!o) notFound();
  const dealer = getDealerProfile(db);
  const canEdit = can(user.role, "sales.create");
  const machines = o.items.filter((i) => i.machine_unit_id).length;
  const cancelled = o.status === "cancelled";
  const confirmed = o.status === "confirmed" || o.status === "invoiced";

  const steps: TimelineStep[] = [
    o.quotation_id && o.quotation_no
      ? { label: "Quotation", note: o.quotation_no, state: "done", href: `/sales/quotations/${o.quotation_id}` }
      : { label: "Quotation", note: "Not used", state: "skipped" },
    { label: "Order drafted", note: formatDate(o.date), state: o.status === "draft" ? "current" : "done" },
    cancelled
      ? { label: "Confirmed", note: "Cancelled", state: "failed" }
      : { label: "Confirmed", note: machines ? "Machines reserved" : undefined, state: confirmed ? (o.status === "confirmed" ? "current" : "done") : "todo" },
    o.invoice
      ? { label: "Invoiced", note: o.invoice.no, state: "done", href: `/sales/invoices/${o.invoice.id}` }
      : { label: "Invoiced", state: cancelled ? "skipped" : "todo" },
  ];

  return (
    <>
      <PrintStyles />
      <div className="print:hidden">
        <PageHeader
          backHref="/sales/orders"
          backLabel="Sales orders"
          icon={<ClipboardCheck />}
          title={o.no}
          badges={<OrderBadge status={o.status} />}
          description={`Sales order dated ${formatDate(o.date)}${o.created_by_name ? `, created by ${o.created_by_name}` : ""}.`}
          actions={
            <>
              {canEdit && o.status === "draft" && (
                <ActionButton
                  action={confirmOrder}
                  fields={{ id: o.id }}
                  label="Confirm order"
                  variant="primary"
                  confirm={machines ? `Confirm this order? ${machines} machine(s) will be reserved for this customer.` : "Confirm this order?"}
                />
              )}
              {canEdit && o.status === "confirmed" && (
                <ButtonLink href={`/sales/invoices/new?order=${o.id}`}>Generate invoice</ButtonLink>
              )}
              {canEdit && (o.status === "draft" || o.status === "confirmed") && (
                <ActionButton
                  action={cancelOrder}
                  fields={{ id: o.id }}
                  label="Cancel order"
                  variant="danger"
                  confirm="Cancel this order? Any reserved machines go back to stock."
                />
              )}
              {o.invoice && <ButtonLink href={`/sales/invoices/${o.invoice.id}`} variant="secondary">View invoice {o.invoice.no}</ButtonLink>}
              <PrintButton />
            </>
          }
        />

        {o.status === "draft" && canEdit && (
          <Alert tone="info" className="mb-4">
            This order is a draft. Confirm it to reserve the machines, then generate the invoice when the customer is ready to buy.
          </Alert>
        )}

        <Card padding="md" className="mb-5">
          <PartyHeader
            name={o.customer_name}
            sub={[o.customer_phone, [o.customer_village, o.customer_district].filter(Boolean).join(", ")].filter(Boolean).join(" | ")}
            facts={[
              { label: "Order total", value: formatINR(o.total) },
              { label: "Items", value: o.items.length },
              { label: "Machines", value: machines },
            ]}
          />
        </Card>
        <Card title="Progress" className="mb-5">
          <DocTimeline steps={steps} label="Order progress" />
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px] print:block">
        <div className="print-doc mx-auto min-w-0 max-w-4xl rounded-xl border border-line bg-white p-6 shadow-md ring-1 ring-black/[0.02] sm:p-8 lg:mx-0 print:mx-auto">
          <DealerHeader
            dealer={dealer}
            title="SALES ORDER"
            right={
              <div className="mt-1 space-y-0.5">
                <MetaLine label="Order no." value={o.no} />
                <MetaLine label="Date" value={formatDate(o.date)} />
                {o.quotation_no && <MetaLine label="Quotation" value={o.quotation_no} />}
                <p className="pt-1 print:hidden"><OrderBadge status={o.status} /></p>
              </div>
            }
          />
          <div className="my-5 grid gap-4 sm:grid-cols-2">
            <PartyBox heading="Customer" customer={o} />
            <div className="rounded-lg border border-line-soft bg-surface-2 p-3 text-xs text-stone-600">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">Reservation</p>
              <p className="mt-1">
                {machines === 0
                  ? "No serialized machines on this order."
                  : o.status === "confirmed"
                    ? `${machines} machine(s) reserved for this customer.`
                    : o.status === "invoiced"
                      ? "Machines sold on the invoice."
                      : o.status === "cancelled"
                        ? "Reservations released."
                        : `${machines} machine(s) will be reserved on confirmation.`}
              </p>
              {o.created_by_name && <p className="mt-1">Created by {o.created_by_name}</p>}
            </div>
          </div>
          <ItemsTable items={o.items} isIgst={o.igst > 0} />
          <div className="mt-5">
            <TotalsBox doc={{ ...o, is_igst: o.igst > 0 ? 1 : 0 }} />
          </div>
        </div>

        <div className="space-y-5 print:hidden">
          <Card title="Summary">
            <DescriptionList
              columns={1}
              items={[
                { label: "Taxable value", value: <span className="tabular-nums">{formatINR(o.taxable)}</span> },
                { label: o.igst > 0 ? "IGST" : "CGST + SGST", value: <span className="tabular-nums">{formatINR(o.igst > 0 ? o.igst : o.cgst + o.sgst)}</span> },
                { label: "Total", value: <span className="font-semibold tabular-nums">{formatINR(o.total)}</span> },
              ]}
            />
          </Card>
        </div>
      </div>
    </>
  );
}
