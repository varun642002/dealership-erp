import { Fragment } from "react";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, BookOpen, Download, Landmark, Wallet } from "lucide-react";
import { Badge, Button, ButtonLink, buttonClass, EmptyRow, FilterBar, Input, PageHeader, ResultCount, Select, StatCard, Table, TableCard, TBody, TD, TH, THead, TR } from "@/components/ui";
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
            <a href={`/accounts/cash-book/export?${qs.toString()}`} className={buttonClass("secondary")}>
              <Download size={16} /> Export CSV
            </a>
          </>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Opening balance" value={formatINR(book.opening)} hint={`Before ${formatDate(book.from)}`} icon={<BookOpen />} iconTone="neutral" />
        <StatCard label="Total in" value={<span className="text-success-ink">{formatINR(book.totals.inflow)}</span>} icon={<ArrowDownLeft />} iconTone="success" />
        <StatCard label="Total out" value={<span className="text-danger-ink">{formatINR(book.totals.outflow)}</span>} icon={<ArrowUpRight />} iconTone="danger" />
        <StatCard label="Closing balance" value={formatINR(book.totals.closing)} hint={`As of ${formatDate(book.to)}`} icon={<Landmark />} iconTone="info" />
      </div>

      <TableCard
        toolbar={
          <FilterBar className="items-end">
            <label className="flex flex-col gap-1 text-label text-muted" htmlFor="cb-from">
              From
              <Input id="cb-from" type="date" name="from" defaultValue={book.from} className="w-40" />
            </label>
            <label className="flex flex-col gap-1 text-label text-muted" htmlFor="cb-to">
              To
              <Input id="cb-to" type="date" name="to" defaultValue={book.to} className="w-40" />
            </label>
            <label className="flex flex-col gap-1 text-label text-muted" htmlFor="cb-mode">
              Mode
              <Select id="cb-mode" name="mode" defaultValue={book.mode ?? ""} className="w-36">
                <option value="">All modes</option>
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="bank">Bank</option>
                <option value="cheque">Cheque</option>
                <option value="finance">Finance</option>
              </Select>
            </label>
            <Button type="submit" variant="secondary">
              Show
            </Button>
            <ResultCount className="self-center">
              {book.entries.length} entr{book.entries.length === 1 ? "y" : "ies"}
            </ResultCount>
          </FilterBar>
        }
      >
        <Table>
          <THead>
            <TR>
              <TH>Date</TH>
              <TH>Type</TH>
              <TH>Reference</TH>
              <TH>Particulars</TH>
              <TH>Mode</TH>
              <TH numeric>In</TH>
              <TH numeric>Out</TH>
              <TH numeric>Balance</TH>
            </TR>
          </THead>
          <TBody>
            <TR className="bg-surface-2">
              <TD colSpan={7} className="font-medium text-muted">
                Opening balance
              </TD>
              <TD numeric className="font-medium">
                {formatINR(book.opening)}
              </TD>
            </TR>
            {book.entries.length === 0 && (
              <EmptyRow cols={8} icon={<Wallet />} title="No transactions in this period">
                Try widening the date range or choosing all modes.
              </EmptyRow>
            )}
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
                      <div className="text-ink">{e.party}</div>
                      <div className="text-small text-muted">{e.description}</div>
                    </TD>
                    <TD className="uppercase text-muted">{e.mode}</TD>
                    <TD numeric className="font-medium text-success-ink">
                      {e.inflow ? formatINR(e.inflow) : ""}
                    </TD>
                    <TD numeric className="font-medium text-danger-ink">
                      {e.outflow ? formatINR(e.outflow) : ""}
                    </TD>
                    <TD numeric className="font-semibold">
                      {formatINR(e.balance)}
                    </TD>
                  </TR>
                  {endOfDay && day && (
                    <TR className="bg-surface-2 text-small text-muted">
                      <TD colSpan={5} align="right">
                        Day total {formatDate(day.date)}
                      </TD>
                      <TD numeric>{formatINR(day.inflow)}</TD>
                      <TD numeric>{formatINR(day.outflow)}</TD>
                      <TD numeric>{formatINR(day.closing)}</TD>
                    </TR>
                  )}
                </Fragment>
              );
            })}
          </TBody>
        </Table>
      </TableCard>
    </>
  );
}
