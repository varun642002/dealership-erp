import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { DocEditor } from "@/components/sales/DocEditor";
import { requirePerm } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { todayISO } from "@/lib/dates";
import { getEditorData, getQuotationById } from "@/lib/sales";
import { impliedDiscount } from "@/lib/sales/calc";
import { paramId } from "@/lib/sales/params";

export const metadata = { title: "Edit quotation" };

export default async function EditQuotationPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePerm("sales.create");
  const id = paramId((await params).id);
  if (!id) notFound();
  const db = getDb();
  const q = getQuotationById(db, id);
  if (!q) notFound();
  if (q.status !== "draft") redirect(`/sales/quotations/${id}`);
  const data = getEditorData(db);
  return (
    <>
      <PageHeader backHref={`/sales/quotations/${q.id}`} backLabel={q.no} title={`Edit ${q.no}`} description="Only draft quotations can be edited." />
      <DocEditor
        mode="quotation"
        {...data}
        today={todayISO()}
        initial={{
          id: q.id,
          customerId: q.customer_id,
          date: q.date,
          validUntil: q.valid_until,
          lines: q.items
            .filter((i) => i.product_id)
            .map((i) => ({
              productId: i.product_id!,
              machineUnitId: i.machine_unit_id,
              qty: i.qty,
              rate: i.rate,
              discount: impliedDiscount(i.qty, i.rate, i.taxable),
            })),
        }}
      />
    </>
  );
}
