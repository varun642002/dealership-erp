import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { DocEditor, type InitialLine } from "@/components/sales/DocEditor";
import { requirePerm } from "@/lib/auth";
import { all, get, getDb } from "@/lib/db";
import { todayISO } from "@/lib/dates";
import { getEditorData, getOrderById } from "@/lib/sales";
import { impliedDiscount } from "@/lib/sales/calc";
import { int, type SP } from "@/lib/sales/params";

export const metadata = { title: "New invoice" };

export default async function NewInvoicePage({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePerm("sales.create");
  const sp = await searchParams;
  const db = getDb();
  const orderId = int(sp.order);

  let customerId = int(sp.customer) ?? null;
  let quotationId: number | null = null;
  const enquiryId = int(sp.enquiry) ?? null;
  const lines: InitialLine[] = [];
  let reservedUnitIds: number[] = [];

  if (orderId) {
    const o = getOrderById(db, orderId);
    if (!o) notFound();
    if (o.status !== "confirmed") redirect(`/sales/orders/${orderId}`);
    customerId = o.customer_id;
    quotationId = o.quotation_id;
    for (const i of o.items) {
      if (!i.product_id) continue;
      lines.push({ productId: i.product_id, machineUnitId: i.machine_unit_id, qty: i.qty, rate: i.rate, discount: impliedDiscount(i.qty, i.rate, i.taxable) });
    }
    reservedUnitIds = all<{ machine_unit_id: number }>(
      db,
      "SELECT machine_unit_id FROM sales_order_items WHERE sales_order_id = ? AND machine_unit_id IS NOT NULL",
      orderId,
    ).map((r) => r.machine_unit_id);
  } else if (enquiryId) {
    const e = get<{ customer_id: number; product_id: number | null }>(db, "SELECT customer_id, product_id FROM enquiries WHERE id = ?", enquiryId);
    if (e) customerId = e.customer_id;
  }

  const data = getEditorData(db, reservedUnitIds);
  const today = todayISO();
  return (
    <>
      <PageHeader
        backHref={orderId ? `/sales/orders/${orderId}` : "/sales/invoices"}
        backLabel={orderId ? "Sales order" : "Invoices"}
        title="New invoice"
        description={orderId ? "Generated from the confirmed sales order. Review the items and create the tax invoice." : "Direct invoice for a cash or walk-in sale."}
      />
      <DocEditor
        mode="invoice"
        {...data}
        today={today}
        initial={{ customerId, date: today, lines, orderId: orderId ?? null, quotationId, enquiryId: enquiryId && customerId ? enquiryId : null }}
      />
    </>
  );
}
