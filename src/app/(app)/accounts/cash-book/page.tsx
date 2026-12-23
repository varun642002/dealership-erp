import { Fragment } from "react";
import Link from "next/link";
import { Download } from "lucide-react";
import { Badge, Button, ButtonLink, Card, CardHeader, EmptyRow, FormField, Input, PageHeader, Select, StatCard, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { getCashBook } from "@/lib/accounts";
import { requirePerm } from "@/lib/auth";
import { formatDate } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { formatINR } from "@/lib/money";

export const metadata = { title: "Cash book" };

const KIND = {
  receipt: { label: "Receipt", tone: "green" },
  expense: { label: "Expense", tone: "amber" },
  supplier_payment: { label: "Supplier payment", tone: "blue" },
} as const;

export default async function CashBookPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; mode?: string }> }) {
  await requirePerm("expenses.manage");
  const sp = await searchParams;
  const book = getCashBook(getDb(), { from: sp.from, to: sp.to, mode: sp.mode });
  const qs = new URLSearchParams({ from: book.from, to: book.to });
  if (book.mode) qs.set("mode", book.mode);
  const dayTotals = new Map(book.days.map((d) => [d.date, d]));
  return (
    <>
      <PageHeader
        title="Cash book"
        description="Day-wise ledger of money received from customers and paid out as expenses and supplier payments."
        actions={
          <>
            <ButtonLink href="/accounts/receivables" variant="secondary">
              Receivables
            </ButtonLink>
            <ButtonLink href="/accounts/payables" variant="secondary">
              Payables
            </ButtonLink>
            <a
              href={`/accounts/cash-book/export?${qs.toString()}`}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-800 hover:bg-stone-50"
            >
              <Download size={16} /> Export CSV
            </a>
          </>
        }
      />
      <form className="mb-4 flex flex-wrap items-end gap-3" role="search">
        <FormField label="From" htmlFor="cb-from">
          <Input id="cb-from" type="date" name="from" defaultValue={book.from} className="w-44" />
        </FormField>
        <FormField label="To" htmlFor="cb-to">
          <Input id="cb-to" type="date" name="to" defaultValue={book.to} className="w-44" />
        </FormField>
        <FormField label="Mode" htmlFor="cb-mode">
          <Select id="cb-mode" name="mode" defaultValue={book.mode ?? ""} className="w-40">
            <option value="">All modes</option>
            <option value="cash">Cash</option>
            <option value="upi">UPI</option>
            <option value="bank">Bank</option>
            <option value="cheque">Cheque</option>
            <option value="finance">Finance</option>
          </Select>
        </FormField>
        <Button type="submit" variant="secondary">
          Show
        </Button>
      </form>

      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Opening balance" value={formatINR(book.opening)} hint={`Before ${formatDate(book.from)}`} />
        <StatCard label="Total in" value={<span className="text-brand-700">{formatINR(book.totals.inflow)}</span>} />
        <StatCard label="Total out" value={<span className="text-red-700">{formatINR(book.totals.outflow)}</span>} />
        <StatCard label="Closing balance" value={formatINR(book.totals.closing)} hint={`As of ${formatDate(book.to)}`} />
      </div>

      <Card>
        <CardHeader title={`${book.entries.length} entr${book.entries.length === 1 ? "y" : "ies"}`} />
        <Table>
          <THead>
            <TR>
              <TH>Date</TH>
              <TH>Type</TH>
              <TH>Reference</TH>
              <TH>Particulars</TH>
              <TH>Mode</TH>
              <TH className="text-right">In</TH>
              <TH className="text-right">Out</TH>
              <TH className="text-right">Balance</TH>
            </TR>
          </THead>
          <TBody>
            <TR className="bg-stone-50/70">
              <TD colSpan={7} className="font-medium text-stone-600">
                Opening balance
              </TD>
              <TD className="text-right font-medium">{formatINR(book.opening)}</TD>
            </TR>
            {book.entries.length === 0 && <EmptyRow cols={8}>No transactions in this period.</EmptyRow>}
            {book.entries.map((e, i) => {
              const k = KIND[e.kind];
              const next = book.entries[i + 1];
              const endOfDay = !next || next.date !== e.date;
              const day = dayTotals.get(e.date);
              return (
                <Fragment key={`${e.kind}-${e.ref}-${i}`}>
                  <TR>
                    <TD className="whitespace-nowrap">{formatDate(e.date)}</TD>
                    <TD>
                      <Badge tone={k.tone}>{k.label}</Badge>
                    </TD>
                    <TD>
                      {e.href ? (
                        <Link href={e.href} className="font-medium text-brand-700 hover:underline">
                          {e.ref}
                        </Link>
                      ) : (
                        e.ref
                      )}
                    </TD>
                    <TD>
                      <div className="text-stone-900">{e.party}</div>
                      <div className="text-xs text-stone-500">{e.description}</div>
                    </TD>
                    <TD className="uppercase">{e.mode}</TD>
                    <TD className="text-right text-brand-700">{e.inflow ? formatINR(e.inflow) : ""}</TD>
                    <TD className="text-right text-red-700">{e.outflow ? formatINR(e.outflow) : ""}</TD>
                    <TD className="text-right font-medium">{formatINR(e.balance)}</TD>
                  </TR>
                  {endOfDay && day && (
                    <TR className="bg-stone-50/70 text-xs text-stone-500">
                      <TD colSpan={5} className="text-right">
                        Day total {formatDate(day.date)}
                      </TD>
                      <TD className="text-right">{formatINR(day.inflow)}</TD>
                      <TD className="text-right">{formatINR(day.outflow)}</TD>
                      <TD className="text-right">{formatINR(day.closing)}</TD>
                    </TR>
                  )}
                </Fragment>
              );
            })}
          </TBody>
        </Table>
      </Card>
    </>
  );
}
