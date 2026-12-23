import Link from "next/link";
import { ClipboardCheck } from "lucide-react";
import { Card, EmptyRow, Input, PageHeader, Select, Table, TBody, TD, TH, THead, TR, buttonClass } from "@/components/ui";
import { Pagination } from "@/components/sales/Pagination";
import { OrderBadge } from "@/components/sales/badges";
import { requirePerm } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { listOrders } from "@/lib/sales";
import { int, str, type SP } from "@/lib/sales/params";

export const metadata = { title: "Sales orders" };

const STATUSES = ["draft", "confirmed", "invoiced", "cancelled"];

export default async function OrdersPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePerm("sales.view");
  const sp = await searchParams;
  const q = str(sp.q);
  const status = str(sp.status);
  const res = listOrders(getDb(), { q, status: STATUSES.includes(status) ? status : undefined, page: int(sp.page) });
  return (
    <>
      <PageHeader title="Sales orders" description="Confirmed orders reserve the selected machines until they are invoiced. Create orders by converting a quotation." />
      <Card>
        <form className="flex flex-wrap items-end gap-3 border-b border-stone-100 p-4" method="get">
          <div className="min-w-48 flex-1">
            <label htmlFor="q" className="mb-1 block text-xs font-medium text-stone-600">Search</label>
            <Input id="q" name="q" defaultValue={q} placeholder="Order no., customer name or phone" />
          </div>
          <div className="w-44">
            <label htmlFor="status" className="mb-1 block text-xs font-medium text-stone-600">Status</label>
            <Select id="status" name="status" defaultValue={status}>
              <option value="">All statuses</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
              ))}
            </Select>
          </div>
          <button type="submit" className={buttonClass("secondary")}>Filter</button>
          {(q || status) && <Link href="/sales/orders" className={buttonClass("ghost")}>Clear</Link>}
        </form>
        <Table>
          <THead>
            <tr>
              <TH>Order</TH>
              <TH>Customer</TH>
              <TH>Quotation</TH>
              <TH>Date</TH>
              <TH>Status</TH>
              <TH className="text-right">Total</TH>
            </tr>
          </THead>
          <TBody>
            {res.rows.length === 0 && (
              <EmptyRow cols={6}>
                <ClipboardCheck className="mx-auto mb-2 text-stone-300" size={28} />
                {q || status ? "No orders match these filters." : "No sales orders yet. Convert an accepted quotation to start one."}
              </EmptyRow>
            )}
            {res.rows.map((r) => (
              <TR key={r.id}>
                <TD><Link href={`/sales/orders/${r.id}`} className="font-medium text-brand-700 hover:underline">{r.no}</Link></TD>
                <TD>
                  <p>{r.customer_name}</p>
                  <p className="text-xs text-stone-500">{r.customer_phone}</p>
                </TD>
                <TD>
                  {r.quotation_id ? <Link href={`/sales/quotations/${r.quotation_id}`} className="text-stone-600 hover:underline">{r.quotation_no}</Link> : "-"}
                </TD>
                <TD>{formatDate(r.date)}</TD>
                <TD><OrderBadge status={r.status} /></TD>
                <TD className="text-right font-medium">{formatINR(r.total)}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
        <Pagination basePath="/sales/orders" params={{ q, status }} page={res.page} pageSize={res.pageSize} total={res.total} />
      </Card>
    </>
  );
}
