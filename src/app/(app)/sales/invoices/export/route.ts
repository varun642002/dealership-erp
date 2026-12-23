import { requirePerm } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { listInvoices } from "@/lib/sales";
import { int, isoDate, str } from "@/lib/sales/params";

const STATUSES = ["unpaid", "partial", "paid", "cancelled"];
const DELIVERY = ["pending", "scheduled", "delivered"];

/** Spreadsheet formula-injection guard + RFC 4180 quoting. */
function cell(v: string | number | null | undefined): string {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s) && typeof v === "string") s = "'" + s;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const rupees = (paise: number) => (paise / 100).toFixed(2);

export async function GET(request: Request) {
  await requirePerm("sales.view");
  const sp = new URL(request.url).searchParams;
  const get = (k: string) => sp.get(k) ?? undefined;
  const status = str(get("status"));
  const delivery = str(get("delivery"));
  const res = listInvoices(getDb(), {
    q: str(get("q")),
    status: STATUSES.includes(status) ? status : undefined,
    delivery: DELIVERY.includes(delivery) ? delivery : undefined,
    customerId: int(get("customer")),
    from: isoDate(get("from")),
    to: isoDate(get("to")),
    page: 1,
    pageSize: 20000,
  });
  const header = [
    "Invoice no", "Date", "Customer", "Phone", "District", "Sale type", "Taxable", "CGST", "SGST", "IGST", "Total", "Paid", "Balance",
    "Payment status", "Delivery status", "Delivery date", "Finance provider", "Loan amount", "Subsidy scheme", "Subsidy amount",
  ];
  const lines = [header.map(cell).join(",")];
  for (const r of res.rows) {
    lines.push(
      [
        r.no, r.date, r.customer_name, r.customer_phone, r.district, r.sale_type, rupees(r.taxable), rupees(r.cgst), rupees(r.sgst), rupees(r.igst),
        rupees(r.total), rupees(r.paid), r.status === "cancelled" ? "0.00" : rupees(r.total - r.paid), r.status, r.delivery_status, r.delivery_date,
        r.finance_provider, rupees(r.loan_amount), r.subsidy_scheme, rupees(r.subsidy_amount),
      ]
        .map(cell)
        .join(","),
    );
  }
  const stamp = new Date().toISOString().slice(0, 10);
  return new Response("\uFEFF" + lines.join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="invoices-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
