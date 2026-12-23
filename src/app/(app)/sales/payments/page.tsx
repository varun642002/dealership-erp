import Link from "next/link";
import { IndianRupee } from "lucide-react";
import { Badge, Card, EmptyRow, Input, Select, StatCard, Table, TBody, TD, TH, THead, TR, buttonClass } from "@/components/ui";
import { Pagination } from "@/components/sales/Pagination";
import { modeLabel } from "@/components/sales/badges";
import { RecordPaymentButton } from "@/components/sales/PaymentForm";
import { requirePerm } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { formatDate, todayISO } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { listOpenInvoices, listPayments } from "@/lib/sales";
import { PAYMENT_MODES } from "@/lib/sales/calc";
import { int, isoDate, str, type SP } from "@/lib/sales/params";

export const metadata = { title: "Payments" };

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePerm("payments.record");
  const sp = await searchParams;
  const db = getDb();
  const q = str(sp.q);
  const mode = (PAYMENT_MODES as readonly string[]).includes(str(sp.mode)) ? str(sp.mode) : "";
  const from = isoDate(sp.from) ?? "";
  const to = isoDate(sp.to) ?? "";
  const res = listPayments(db, { q, mode, from, to, page: int(sp.page) });
  const open = listOpenInvoices(db);
  const filtered = Boolean(q || mode || from || to);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-stone-900 sm:text-2xl">Payments</h1>
          <p className="mt-1 text-sm text-stone-500">All receipts against customer invoices.</p>
        </div>
        <RecordPaymentButton invoices={open} today={todayISO()} />
      </div>

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <StatCard label="Receipts" value={res.total} hint={filtered ? "matching filters" : "all time"} />
        <StatCard label="Amount received" value={formatINR(res.sumAmount)} />
        <StatCard label="Open invoices" value={open.length} hint={`${formatINR(open.reduce((s, i) => s + i.balance, 0))} to collect`} />
      </div>

      <Card>
        <form className="grid gap-3 border-b border-stone-100 p-4 sm:grid-cols-2 lg:grid-cols-5" method="get">
          <div className="lg:col-span-2">
            <label htmlFor="q" className="mb-1 block text-xs font-medium text-stone-600">Search</label>
            <Input id="q" name="q" defaultValue={q} placeholder="Invoice no., customer or reference" />
          </div>
          <div>
            <label htmlFor="mode" className="mb-1 block text-xs font-medium text-stone-600">Mode</label>
            <Select id="mode" name="mode" defaultValue={mode}>
              <option value="">All modes</option>
              {PAYMENT_MODES.map((m) => (
                <option key={m} value={m}>{modeLabel(m)}</option>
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
          <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-5">
            <button type="submit" className={buttonClass("secondary")}>Apply filters</button>
            {filtered && <Link href="/sales/payments" className={buttonClass("ghost")}>Clear</Link>}
          </div>
        </form>
        <Table>
          <THead>
            <tr>
              <TH>Date</TH>
              <TH>Invoice</TH>
              <TH>Customer</TH>
              <TH>Mode</TH>
              <TH>Reference</TH>
              <TH>Received by</TH>
              <TH className="text-right">Amount</TH>
            </tr>
          </THead>
          <TBody>
            {res.rows.length === 0 && (
              <EmptyRow cols={7}>
                <IndianRupee className="mx-auto mb-2 text-stone-300" size={28} />
                {filtered ? "No payments match these filters." : "No payments recorded yet."}
              </EmptyRow>
            )}
            {res.rows.map((p) => (
              <TR key={p.id}>
                <TD>{formatDate(p.date)}</TD>
                <TD><Link href={`/sales/invoices/${p.invoice_id}`} className="font-medium text-brand-700 hover:underline">{p.invoice_no}</Link></TD>
                <TD>{p.customer_name}</TD>
                <TD><Badge tone={p.mode === "finance" ? "blue" : "gray"}>{modeLabel(p.mode)}</Badge></TD>
                <TD>{p.ref_no || "-"}</TD>
                <TD>{p.received_by_name || "-"}</TD>
                <TD className="text-right font-medium">{formatINR(p.amount)}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
        <Pagination basePath="/sales/payments" params={{ q, mode, from, to }} page={res.page} pageSize={res.pageSize} total={res.total} />
      </Card>
    </>
  );
}
