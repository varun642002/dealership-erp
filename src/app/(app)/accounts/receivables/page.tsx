import Link from "next/link";
import { Fragment } from "react";
import { Badge, ButtonLink, Card, EmptyRow, PageHeader, StatCard, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { AGEING_BUCKETS, getReceivablesSummary, type AgeingBucket } from "@/lib/accounts";
import { requirePerm } from "@/lib/auth";
import { formatDate } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { formatINR } from "@/lib/money";

export const metadata = { title: "Receivables" };

const TONE: Record<AgeingBucket, "green" | "amber" | "earth" | "red"> = { "0-30": "green", "31-60": "amber", "61-90": "earth", "90+": "red" };

export default async function ReceivablesPage() {
  await requirePerm("payments.record");
  const s = getReceivablesSummary(getDb());
  return (
    <>
      <PageHeader
        title="Receivables"
        description={`Money customers still owe you, aged from the invoice date as of ${formatDate(s.asOf)}.`}
        actions={
          <>
            <ButtonLink href="/accounts/payables" variant="secondary">
              Payables
            </ButtonLink>
            <ButtonLink href="/accounts/cash-book" variant="secondary">
              Cash book
            </ButtonLink>
          </>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard label="Total outstanding" value={formatINR(s.total)} hint={`${s.invoiceCount} invoice${s.invoiceCount === 1 ? "" : "s"}, ${s.customers.length} customer${s.customers.length === 1 ? "" : "s"}`} />
        {AGEING_BUCKETS.map((b) => (
          <StatCard key={b} label={`${b} days`} value={<span className={b === "90+" && s.buckets[b] > 0 ? "text-red-700" : ""}>{formatINR(s.buckets[b])}</span>} />
        ))}
      </div>

      <Card>
        <Table>
          <THead>
            <TR>
              <TH>Customer</TH>
              {AGEING_BUCKETS.map((b) => (
                <TH key={b} className="text-right">
                  {b}
                </TH>
              ))}
              <TH className="text-right">Outstanding</TH>
            </TR>
          </THead>
          <TBody>
            {s.customers.length === 0 && <EmptyRow cols={6}>Nothing outstanding. All invoices are settled.</EmptyRow>}
            {s.customers.map((c) => (
              <Fragment key={c.customerId}>
                <TR className="bg-stone-50/60">
                  <TD>
                    <Link href={`/customers/${c.customerId}`} className="font-semibold text-stone-900 hover:underline">
                      {c.name}
                    </Link>
                    <div className="text-xs text-stone-500">{c.phone}</div>
                  </TD>
                  {AGEING_BUCKETS.map((b) => (
                    <TD key={b} className="text-right">
                      {c.buckets[b] ? formatINR(c.buckets[b]) : <span className="text-stone-300">-</span>}
                    </TD>
                  ))}
                  <TD className="text-right font-semibold">{formatINR(c.outstanding)}</TD>
                </TR>
                {c.invoices.map((i) => (
                  <TR key={i.id}>
                    <TD className="pl-8 text-sm">
                      <Link href={`/sales/invoices/${i.id}`} className="font-medium text-brand-700 hover:underline">
                        {i.no}
                      </Link>
                      <span className="ml-2 text-xs text-stone-500">
                        {formatDate(i.date)} | total {formatINR(i.total)} | paid {formatINR(i.paid)}
                      </span>
                    </TD>
                    <TD colSpan={4} className="text-right">
                      <Badge tone={TONE[i.bucket]}>{i.ageDays} days</Badge>
                    </TD>
                    <TD className="text-right text-sm">{formatINR(i.balance)}</TD>
                  </TR>
                ))}
              </Fragment>
            ))}
          </TBody>
        </Table>
      </Card>
    </>
  );
}
