import Link from "next/link";
import { IndianRupee } from "lucide-react";
import {
  Badge,
  Button,
  EmptyRow,
  FilterBar,
  FilterChip,
  PageHeader,
  Pagination,
  ResultCount,
  SearchInput,
  StatCard,
  Table,
  TableCard,
  TBody,
  TD,
  TH,
  THead,
  TR,
  buttonClass,
} from "@/components/ui";
import { modeLabel } from "@/components/sales/badges";
import { RecordPaymentButton } from "@/components/sales/PaymentForm";
import { DateFilter } from "@/components/sales/RecordParts";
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
  const filters = { q, mode, from, to };
  const chipHref = (m: string) => {
    const qs = new URLSearchParams(Object.entries({ ...filters, mode: m }).filter(([, v]) => v)).toString();
    return qs ? `/sales/payments?${qs}` : "/sales/payments";
  };

  return (
    <>
      <PageHeader
        title="Payments"
        description="All receipts against customer invoices."
        actions={<RecordPaymentButton invoices={open} today={todayISO()} />}
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <StatCard label="Receipts" value={res.total} hint={filtered ? "matching filters" : "all time"} />
        <StatCard label="Amount received" value={formatINR(res.sumAmount)} />
        <StatCard label="Open invoices" value={open.length} hint={`${formatINR(open.reduce((s, i) => s + i.balance, 0))} to collect`} />
      </div>

      <TableCard
        toolbar={
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <FilterChip href={chipHref("")} active={!mode}>All modes</FilterChip>
              {PAYMENT_MODES.map((m) => (
                <FilterChip key={m} href={chipHref(m)} active={mode === m}>
                  {modeLabel(m)}
                </FilterChip>
              ))}
            </div>
            <FilterBar>
              {mode && <input type="hidden" name="mode" value={mode} />}
              <SearchInput name="q" defaultValue={q} placeholder="Invoice no., customer or reference" />
              <DateFilter name="from" label="From" defaultValue={from} />
              <DateFilter name="to" label="To" defaultValue={to} />
              <Button type="submit" variant="secondary">Apply</Button>
              {filtered && <Link href="/sales/payments" className={buttonClass("ghost")}>Clear</Link>}
              <ResultCount>{res.total} {res.total === 1 ? "receipt" : "receipts"}</ResultCount>
            </FilterBar>
          </div>
        }
        footer={<Pagination basePath="/sales/payments" params={filters} page={res.page} pageSize={res.pageSize} total={res.total} noun="receipts" />}
      >
        <Table>
          <THead>
            <tr>
              <TH>Date</TH>
              <TH>Invoice</TH>
              <TH>Customer</TH>
              <TH>Mode</TH>
              <TH>Reference</TH>
              <TH>Received by</TH>
              <TH numeric>Amount</TH>
            </tr>
          </THead>
          <TBody>
            {res.rows.length === 0 && (
              <EmptyRow
                cols={7}
                icon={<IndianRupee />}
                title={filtered ? "No payments match these filters" : "No payments recorded yet"}
                action={
                  filtered ? <Link href="/sales/payments" className={buttonClass("secondary", "sm")}>Clear filters</Link> : undefined
                }
              >
                {filtered ? "Try a wider date range or another mode." : "Receipts show up here as soon as a payment is recorded against an invoice."}
              </EmptyRow>
            )}
            {res.rows.map((p) => (
              <TR key={p.id}>
                <TD className="whitespace-nowrap">{formatDate(p.date)}</TD>
                <TD><Link href={`/sales/invoices/${p.invoice_id}`} className="font-medium text-brand-700 hover:underline">{p.invoice_no}</Link></TD>
                <TD>{p.customer_name}</TD>
                <TD><Badge tone={p.mode === "finance" ? "info" : "neutral"}>{modeLabel(p.mode)}</Badge></TD>
                <TD>{p.ref_no || "-"}</TD>
                <TD>{p.received_by_name || "-"}</TD>
                <TD numeric className="font-medium">{formatINR(p.amount)}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </TableCard>
    </>
  );
}
