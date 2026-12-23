import { PageHeader } from "@/components/ui";
import { DocEditor, type InitialLine } from "@/components/sales/DocEditor";
import { requirePerm } from "@/lib/auth";
import { get, getDb } from "@/lib/db";
import { addDays, todayISO } from "@/lib/dates";
import { getEditorData } from "@/lib/sales";
import { int, type SP } from "@/lib/sales/params";

export const metadata = { title: "New quotation" };

export default async function NewQuotationPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePerm("sales.create");
  const sp = await searchParams;
  const db = getDb();
  const data = getEditorData(db);

  let customerId = int(sp.customer) ?? null;
  const enquiryId = int(sp.enquiry) ?? null;
  const lines: InitialLine[] = [];
  if (enquiryId) {
    const e = get<{ customer_id: number; product_id: number | null }>(db, "SELECT customer_id, product_id FROM enquiries WHERE id = ?", enquiryId);
    if (e) {
      customerId = e.customer_id;
      const p = e.product_id ? data.products.find((x) => x.id === e.product_id) : undefined;
      if (p) lines.push({ productId: p.id, machineUnitId: null, qty: 1, rate: p.base_price, discount: 0 });
    }
  }
  const today = todayISO();
  return (
    <>
      <PageHeader backHref="/sales/quotations" backLabel="Quotations" title="New quotation" description={enquiryId ? "Prefilled from the customer enquiry." : "Pick a customer, add machines or parts and review the GST."} />
      <DocEditor
        mode="quotation"
        {...data}
        today={today}
        initial={{ customerId, enquiryId: enquiryId && customerId ? enquiryId : null, date: today, validUntil: addDays(today, 15), lines }}
      />
    </>
  );
}
