import Link from "next/link";
import { InvoiceButton } from "@/components/procurement/InvoiceForm";
import { PayButton } from "@/components/procurement/PayButton";
import { PayStatusBadge } from "@/components/procurement/shared";
import { Button, ButtonLink, Card, EmptyRow, Input, PageHeader, Select, StatCard, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { requirePerm } from "@/lib/auth";
import { formatDate, todayISO } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { formatINR } from "@/lib/money";
import { listBillablePurchaseOrders, listPurchaseInvoices } from "@/lib/procurement";

export const metadata = { title: "Purchase invoices" };

export default async function PurchaseInvoicesPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; po?: string }> }) {
  await requirePerm("purchases.manage");
  const { status, q, po } = await searchParams;
  const db = getDb();
  const rows = listPurchaseInvoices(db, { status, q });
  const billable = listBillablePurchaseOrders(db);
  const today = todayISO();
  const filtered = Boolean(status || q);
  const unpaid = rows.filter((r) => r.payment_status !== "paid").reduce((s, r) => s + r.amount, 0);
  return (
    <>
      <PageHeader
        title="Purchase invoices"
        description="Supplier invoices recorded against purchase orders, and their payment status."
        actions={<InvoiceButton pos={billable} today={today} initialPoId={/^\d+$/.test(po ?? "") ? Number(po) : null} />}
      />
      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Invoices shown" value={rows.length} />
        <StatCard label="Value shown" value={formatINR(rows.reduce((s, r) => s + r.amount, 0))} />
        <StatCard label="Not fully paid (invoice value)" value={formatINR(unpaid)} />
      </div>
      <form className="mb-4 flex flex-wrap gap-2" role="search">
        <Input name="q" defaultValue={q ?? ""} placeholder="Search invoice no., PO or supplier" aria-label="Search purchase invoices" className="max-w-xs" />
        <Select name="status" defaultValue={status ?? ""} aria-label="Payment status" className="max-w-[11rem]">
          <option value="">All payment states</option>
          <option value="unpaid">Unpaid</option>
          <option value="partial">Partly paid</option>
          <option value="paid">Paid</option>
        </Select>
        <Button type="submit" variant="secondary">
          Filter
        </Button>
        {filtered && (
          <ButtonLink href="/procurement/invoices" variant="ghost">
            Clear
          </ButtonLink>
        )}
      </form>
      <Card>
        <Table>
          <THead>
            <TR>
              <TH>Invoice no.</TH>
              <TH>Supplier</TH>
              <TH>PO</TH>
              <TH>Date</TH>
              <TH className="text-right">Amount</TH>
              <TH>Payment</TH>
              <TH className="text-right">PO balance</TH>
              <TH />
            </TR>
          </THead>
          <TBody>
            {rows.length === 0 && <EmptyRow cols={8}>{filtered ? "No invoices match these filters." : "No supplier invoices recorded yet."}</EmptyRow>}
            {rows.map((r) => (
              <TR key={r.id}>
                <TD className="font-medium">{r.supplier_invoice_no}</TD>
                <TD>
                  <Link href={`/procurement/suppliers/${r.supplier_id}`} className="hover:underline">
                    {r.supplier_name}
                  </Link>
                </TD>
                <TD>
                  <Link href={`/procurement/orders/${r.po_id}`} className="text-brand-700 hover:underline">
                    {r.po_no}
                  </Link>
                </TD>
                <TD>{formatDate(r.date)}</TD>
                <TD className="text-right">{formatINR(r.amount)}</TD>
                <TD>
                  <PayStatusBadge status={r.payment_status} />
                </TD>
                <TD className="text-right">{formatINR(r.po_balance)}</TD>
                <TD className="text-right">
                  <PayButton poId={r.po_id} balance={r.po_balance} today={today} label="Pay" variant="secondary" size="sm" />
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>
    </>
  );
}
