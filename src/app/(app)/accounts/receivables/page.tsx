import Link from "next/link";
import { Fragment } from "react";
import { Users } from "lucide-react";
import { AgeingBar } from "@/components/accounts/AgeingBar";
import { Avatar, Badge, ButtonLink, EmptyRow, PageHeader, ResultCount, Table, TableCard, TBody, TD, TH, THead, TR } from "@/components/ui";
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
      <AgeingBar
        title="Total outstanding"
        total={s.total}
        buckets={s.buckets}
        hint={`${s.invoiceCount} invoice${s.invoiceCount === 1 ? "" : "s"}, ${s.customers.length} customer${s.customers.length === 1 ? "" : "s"}`}
      />

      <TableCard
        toolbar={
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-section text-ink">By customer</h2>
            <ResultCount>
              {s.customers.length} customer{s.customers.length === 1 ? "" : "s"}
            </ResultCount>
          </div>
        }
      >
        <Table>
          <THead>
            <TR>
              <TH>Customer</TH>
              {AGEING_BUCKETS.map((b) => (
                <TH key={b} numeric>
                  {b} days
                </TH>
              ))}
              <TH numeric>Outstanding</TH>
            </TR>
          </THead>
          <TBody>
            {s.customers.length === 0 && (
              <EmptyRow cols={6} icon={<Users />} title="Nothing outstanding">
                All invoices are settled.
              </EmptyRow>
            )}
            {s.customers.map((c) => (
              <Fragment key={c.customerId}>
                <TR className="bg-surface-2">
                  <TD>
                    <Link href={`/customers/${c.customerId}`} className="inline-flex items-center gap-2.5">
                      <Avatar name={c.name} size="xs" />
                      <span>
                        <span className="block font-semibold text-ink hover:text-brand-700 hover:underline">{c.name}</span>
                        <span className="block text-small font-normal text-muted">{c.phone}</span>
                      </span>
                    </Link>
                  </TD>
                  {AGEING_BUCKETS.map((b) => (
                    <TD key={b} numeric>
                      {c.buckets[b] ? formatINR(c.buckets[b]) : <span className="text-faint">-</span>}
                    </TD>
                  ))}
                  <TD numeric className="font-semibold">
                    {formatINR(c.outstanding)}
                  </TD>
                </TR>
                {c.invoices.map((i) => (
                  <TR key={i.id}>
                    <TD className="pl-10">
                      <Link href={`/sales/invoices/${i.id}`} className="font-medium text-brand-700 hover:underline">
                        {i.no}
                      </Link>
                      <span className="ml-2 text-small text-muted">
                        {formatDate(i.date)} | total {formatINR(i.total)} | paid {formatINR(i.paid)}
                      </span>
                    </TD>
                    <TD colSpan={4} align="right">
                      <Badge tone={TONE[i.bucket]}>{i.ageDays} days</Badge>
                    </TD>
                    <TD numeric>{formatINR(i.balance)}</TD>
                  </TR>
                ))}
              </Fragment>
            ))}
          </TBody>
        </Table>
      </TableCard>
    </>
  );
}
