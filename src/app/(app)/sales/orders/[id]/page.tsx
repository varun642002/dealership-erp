import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Card, CardBody, buttonClass } from "@/components/ui";
import { ActionButton } from "@/components/sales/ActionButton";
import { OrderBadge } from "@/components/sales/badges";
import { DealerHeader, ItemsTable, MetaLine, PartyBox, TotalsBox } from "@/components/sales/DocParts";
import { PrintButton, PrintStyles } from "@/components/sales/PrintTools";
import { requirePerm } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { formatDate } from "@/lib/dates";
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

  return (
    <>
      <PrintStyles />
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3 print:hidden">
        <Link href="/sales/orders" className="inline-flex items-center gap-1 text-sm text-stone-600 hover:text-stone-900">
          <ArrowLeft size={14} /> Sales orders
        </Link>
        <div className="flex flex-wrap items-start gap-2">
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
            <Link href={`/sales/invoices/new?order=${o.id}`} className={buttonClass("primary")}>Generate invoice</Link>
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
          {o.invoice && <Link href={`/sales/invoices/${o.invoice.id}`} className={buttonClass("secondary")}>View invoice {o.invoice.no}</Link>}
          <PrintButton />
        </div>
      </div>

      {o.status === "draft" && canEdit && (
        <Card className="mb-4 print:hidden">
          <CardBody className="text-sm text-stone-600">
            This order is a draft. Confirm it to reserve the machines, then generate the invoice when the customer is ready to buy.
          </CardBody>
        </Card>
      )}

      <div className="print-doc mx-auto max-w-4xl rounded-xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
        <DealerHeader
          dealer={dealer}
          title="SALES ORDER"
          right={
            <div className="mt-1 space-y-0.5">
              <MetaLine label="Order no." value={o.no} />
              <MetaLine label="Date" value={formatDate(o.date)} />
              {o.quotation_no && <MetaLine label="Quotation" value={o.quotation_no} />}
              <p className="pt-1"><OrderBadge status={o.status} /></p>
            </div>
          }
        />
        <div className="my-4 grid gap-4 sm:grid-cols-2">
          <PartyBox heading="Customer" customer={o} />
          <div className="rounded-lg bg-stone-50 p-3 text-xs text-stone-600">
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
        <div className="mt-4">
          <TotalsBox doc={{ ...o, is_igst: o.igst > 0 ? 1 : 0 }} />
        </div>
      </div>
    </>
  );
}
