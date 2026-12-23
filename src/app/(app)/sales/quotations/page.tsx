import Link from "next/link";
import { FileText } from "lucide-react";
import { ButtonLink, Card, EmptyRow, Input, Select, Table, TBody, TD, TH, THead, TR, buttonClass } from "@/components/ui";
import { Pagination } from "@/components/sales/Pagination";
import { QuotationBadge } from "@/components/sales/badges";
import { requirePerm } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { can } from "@/lib/permissions";
import { listQuotations } from "@/lib/sales";
import { int, str, type SP } from "@/lib/sales/params";

export const metadata = { title: "Quotations" };

const STATUSES = ["draft", "sent", "accepted", "rejected", "converted"];

export default async function QuotationsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requirePerm("sales.view");
  const sp = await searchParams;
  const q = str(sp.q);
  const status = str(sp.status);
  const res = listQuotations(getDb(), { q, status: STATUSES.includes(status) ? status : undefined, page: int(sp.page) });
  const canCreate = can(user.role, "sales.create");

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-stone-900 sm:text-2xl">Quotations</h1>
          <p className="mt-1 text-sm text-stone-500">Price offers sent to customers. Accepted quotations convert into sales orders.</p>
        </div>
        {canCreate && <ButtonLink href="/sales/quotations/new">New quotation</ButtonLink>}
      </div>
      <Card>
        <form className="flex flex-wrap items-end gap-3 border-b border-stone-100 p-4" method="get">
          <div className="min-w-48 flex-1">
            <label htmlFor="q" className="mb-1 block text-xs font-medium text-stone-600">Search</label>
            <Input id="q" name="q" defaultValue={q} placeholder="Quotation no., customer name or phone" />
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
          {(q || status) && <Link href="/sales/quotations" className={buttonClass("ghost")}>Clear</Link>}
        </form>
        <Table>
          <THead>
            <tr>
              <TH>Quotation</TH>
              <TH>Customer</TH>
              <TH>Date</TH>
              <TH>Valid until</TH>
              <TH>Status</TH>
              <TH className="text-right">Total</TH>
            </tr>
          </THead>
          <TBody>
            {res.rows.length === 0 && (
              <EmptyRow cols={6}>
                <FileText className="mx-auto mb-2 text-stone-300" size={28} />
                {q || status ? "No quotations match these filters." : "No quotations yet. Create the first one for a customer enquiry."}
              </EmptyRow>
            )}
            {res.rows.map((r) => (
              <TR key={r.id}>
                <TD>
                  <Link href={`/sales/quotations/${r.id}`} className="font-medium text-brand-700 hover:underline">{r.no}</Link>
                </TD>
                <TD>
                  <p>{r.customer_name}</p>
                  <p className="text-xs text-stone-500">{r.customer_phone}</p>
                </TD>
                <TD>{formatDate(r.date)}</TD>
                <TD>{formatDate(r.valid_until) || "-"}</TD>
                <TD><QuotationBadge status={r.status} validUntil={r.valid_until} /></TD>
                <TD className="text-right font-medium">{formatINR(r.total)}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
        <Pagination basePath="/sales/quotations" params={{ q, status }} page={res.page} pageSize={res.pageSize} total={res.total} />
      </Card>
    </>
  );
}
