import Link from "next/link";
import { Download, Receipt } from "lucide-react";
import { Card, EmptyRow, Input, Select, StatCard, Table, TBody, TD, TH, THead, TR, buttonClass, ButtonLink } from "@/components/ui";
import { Pagination } from "@/components/sales/Pagination";
import { DeliveryBadge, InvoiceBadge } from "@/components/sales/badges";
import { requirePerm } from "@/lib/auth";
import { get, getDb } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { can } from "@/lib/permissions";
import { listInvoices } from "@/lib/sales";
import { int, isoDate, str, type SP } from "@/lib/sales/params";

export const metadata = { title: "Invoices" };

const STATUSES = ["unpaid", "partial", "paid", "cancelled"];
const DELIVERY = ["pending", "scheduled", "delivered"];

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requirePerm("sales.view");
  const sp = await searchParams;
  const db = getDb();
  const q = str(sp.q);
  const status = STATUSES.includes(str(sp.status)) ? str(sp.status) : "";
  const delivery = DELIVERY.includes(str(sp.delivery)) ? str(sp.delivery) : "";
  const customerId = int(sp.customer);
  const from = isoDate(sp.from) ?? "";
  const to = isoDate(sp.to) ?? "";
  const res = listInvoices(db, { q, status, delivery, customerId, from, to, page: int(sp.page) });
  const customer = customerId ? get<{ name: string }>(db, "SELECT name FROM customers WHERE id = ?", customerId) : undefined;
  const filters = { q, status, delivery, customer: customerId ? String(customerId) : "", from, to };
  const exportQs = new URLSearchParams(Object.entries(filters).filter(([, v]) => v)).toString();
  const filtered = Boolean(q || status || delivery || customerId || from || to);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-stone-900 sm:text-2xl">Invoices</h1>
          <p className="mt-1 text-sm text-stone-500">GST tax invoices for machinery and spare parts.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`/sales/invoices/export${exportQs ? "?" + exportQs : ""}`} className={buttonClass("secondary")}>
            <Download size={16} /> Export CSV
          </a>
          {can(user.role, "sales.create") && <ButtonLink href="/sales/invoices/new">New invoice</ButtonLink>}
        </div>
      </div>

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <StatCard label="Invoices" value={res.total} hint={filtered ? "matching filters" : "all time"} />
        <StatCard label="Billed" value={formatINR(res.sumTotal)} hint="excluding cancelled" />
        <StatCard label="Outstanding" value={formatINR(res.sumTotal - res.sumPaid)} hint={`${formatINR(res.sumPaid)} collected`} />
      </div>

      <Card>
        <form className="grid gap-3 border-b border-stone-100 p-4 sm:grid-cols-2 lg:grid-cols-6" method="get">
          {customerId && <input type="hidden" name="customer" value={customerId} />}
          <div className="lg:col-span-2">
            <label htmlFor="q" className="mb-1 block text-xs font-medium text-stone-600">
              {customer ? `Customer: ${customer.name}` : "Search"}
            </label>
            <Input id="q" name="q" defaultValue={q} placeholder="Invoice no., customer name or phone" />
          </div>
          <div>
            <label htmlFor="status" className="mb-1 block text-xs font-medium text-stone-600">Payment</label>
            <Select id="status" name="status" defaultValue={status}>
              <option value="">All</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="delivery" className="mb-1 block text-xs font-medium text-stone-600">Delivery</label>
            <Select id="delivery" name="delivery" defaultValue={delivery}>
              <option value="">All</option>
              {DELIVERY.map((s) => (
                <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="from" className="mb-1 block text-xs font-medium text-stone-600">From</label>
            <Input id="from" name="from" type="date" defaultValue={from} />
          </div>
          <div>
            <label htmlFor="to" className="mb-1 block text-xs font-medium text-stone-600">To</label>
            <Input id="to" name="to" type="date" defaultValue={to} />
          </div>
          <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-6">
            <button type="submit" className={buttonClass("secondary")}>Apply filters</button>
            {filtered && <Link href="/sales/invoices" className={buttonClass("ghost")}>Clear</Link>}
          </div>
        </form>
        <Table>
          <THead>
            <tr>
              <TH>Invoice</TH>
              <TH>Customer</TH>
              <TH>Date</TH>
              <TH>Type</TH>
              <TH>Payment</TH>
              <TH>Delivery</TH>
              <TH className="text-right">Total</TH>
              <TH className="text-right">Balance</TH>
            </tr>
          </THead>
          <TBody>
            {res.rows.length === 0 && (
              <EmptyRow cols={8}>
                <Receipt className="mx-auto mb-2 text-stone-300" size={28} />
                {filtered ? "No invoices match these filters." : "No invoices yet."}
              </EmptyRow>
            )}
            {res.rows.map((r) => (
              <TR key={r.id}>
                <TD><Link href={`/sales/invoices/${r.id}`} className="font-medium text-brand-700 hover:underline">{r.no}</Link></TD>
                <TD>
                  <Link href={`/sales/invoices?customer=${r.customer_id}`} className="hover:underline">{r.customer_name}</Link>
                  <p className="text-xs text-stone-500">{r.customer_phone}</p>
                </TD>
                <TD>{formatDate(r.date)}</TD>
                <TD className="capitalize">{r.sale_type}</TD>
                <TD><InvoiceBadge status={r.status} /></TD>
                <TD><DeliveryBadge status={r.delivery_status} /></TD>
                <TD className="text-right font-medium">{formatINR(r.total)}</TD>
                <TD className="text-right">{r.status === "cancelled" ? "-" : formatINR(r.total - r.paid)}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
        <Pagination basePath="/sales/invoices" params={filters} page={res.page} pageSize={res.pageSize} total={res.total} />
      </Card>
    </>
  );
}
