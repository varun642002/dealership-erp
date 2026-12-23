import Link from "next/link";
import { AlertCircle, Receipt, Wallet } from "lucide-react";
import { InvoiceButton } from "@/components/procurement/InvoiceForm";
import { PayButton } from "@/components/procurement/PayButton";
import { PayStatusBadge } from "@/components/procurement/shared";
import { Button, ButtonLink, EmptyRow, FilterBar, FilterChip, PageHeader, ResultCount, SearchInput, StatCard, Table, TableCard, TBody, TD, TH, THead, TR } from "@/components/ui";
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
  const chipHref = (s: string) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (s) sp.set("status", s);
    const qs = sp.toString();
    return qs ? `/procurement/invoices?${qs}` : "/procurement/invoices";
  };
  const unpaid = rows.filter((r) => r.payment_status !== "paid").reduce((s, r) => s + r.amount, 0);
  return (
    <>
      <PageHeader
        title="Purchase invoices"
        description="Supplier invoices recorded against purchase orders, and their payment status."
        actions={<InvoiceButton pos={billable} today={today} initialPoId={/^\d+$/.test(po ?? "") ? Number(po) : null} />}
      />
      <div className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Invoices shown" value={rows.length} icon={<Receipt />} iconTone="info" />
        <StatCard label="Value shown" value={formatINR(rows.reduce((s, r) => s + r.amount, 0))} icon={<Wallet />} iconTone="success" />
        <StatCard label="Not fully paid (invoice value)" value={formatINR(unpaid)} icon={<AlertCircle />} iconTone={unpaid > 0 ? "warning" : "neutral"} />
      </div>
      <TableCard
        toolbar={
          <div className="space-y-3">
            <FilterBar>
              {status && <input type="hidden" name="status" value={status} />}
              <SearchInput name="q" defaultValue={q ?? ""} placeholder="Search invoice no., PO or supplier" aria-label="Search purchase invoices" />
              <Button type="submit" variant="secondary">
                Search
              </Button>
              {filtered && (
                <ButtonLink href="/procurement/invoices" variant="ghost">
                  Clear
                </ButtonLink>
              )}
              <ResultCount>
                {rows.length} invoice{rows.length === 1 ? "" : "s"}
              </ResultCount>
            </FilterBar>
            <div className="flex gap-2 overflow-x-auto pb-0.5" role="group" aria-label="Filter by payment status">
              {[
                { value: "", label: "All" },
                { value: "unpaid", label: "Unpaid" },
                { value: "partial", label: "Partly paid" },
                { value: "paid", label: "Paid" },
              ].map((c) => (
                <FilterChip key={c.value} href={chipHref(c.value)} active={(status ?? "") === c.value}>
                  {c.label}
                </FilterChip>
              ))}
            </div>
          </div>
        }
      >
        <Table>
          <THead>
            <TR>
              <TH>Invoice no.</TH>
              <TH>Supplier</TH>
              <TH>PO</TH>
              <TH>Date</TH>
              <TH numeric>Amount</TH>
              <TH>Payment</TH>
              <TH numeric>PO balance</TH>
              <TH className="w-24" />
            </TR>
          </THead>
          <TBody>
            {rows.length === 0 && (
              <EmptyRow
                cols={8}
                icon={<Receipt />}
                title={filtered ? "No invoices match these filters" : "No supplier invoices recorded yet"}
                action={
                  filtered ? (
                    <ButtonLink href="/procurement/invoices" variant="secondary" size="sm">
                      Clear filters
                    </ButtonLink>
                  ) : undefined
                }
              >
                {filtered ? "Try another payment status or search." : "Record a supplier invoice from a purchase order that has been ordered or received."}
              </EmptyRow>
            )}
            {rows.map((r) => (
              <TR key={r.id}>
                <TD className="font-medium">{r.supplier_invoice_no}</TD>
                <TD>
                  <Link href={`/procurement/suppliers/${r.supplier_id}`} className="hover:text-brand-700 hover:underline">
                    {r.supplier_name}
                  </Link>
                </TD>
                <TD>
                  <Link href={`/procurement/orders/${r.po_id}`} className="text-brand-700 hover:underline">
                    {r.po_no}
                  </Link>
                </TD>
                <TD className="whitespace-nowrap">{formatDate(r.date)}</TD>
                <TD numeric className="font-medium">
                  {formatINR(r.amount)}
                </TD>
                <TD>
                  <PayStatusBadge status={r.payment_status} />
                </TD>
                <TD numeric>{formatINR(r.po_balance)}</TD>
                <TD align="right">
                  <PayButton poId={r.po_id} balance={r.po_balance} today={today} label="Pay" variant="secondary" size="sm" />
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </TableCard>
    </>
  );
}
