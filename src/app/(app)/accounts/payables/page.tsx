import Link from "next/link";
import { Fragment } from "react";
import { Truck } from "lucide-react";
import { AgeingBar } from "@/components/accounts/AgeingBar";
import { PayButton } from "@/components/procurement/PayButton";
import { Avatar, Badge, ButtonLink, EmptyRow, PageHeader, ResultCount, Table, TableCard, TBody, TD, TH, THead, TR } from "@/components/ui";
import { getPayablesSummary, type AgeingBucket } from "@/lib/accounts";
import { requirePerm } from "@/lib/auth";
import { formatDate, todayISO } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { formatINR } from "@/lib/money";
import { can } from "@/lib/permissions";

export const metadata = { title: "Payables" };

const TONE: Record<AgeingBucket, "green" | "amber" | "earth" | "red"> = { "0-30": "green", "31-60": "amber", "61-90": "earth", "90+": "red" };

export default async function PayablesPage() {
  const user = await requirePerm("expenses.manage");
  const s = getPayablesSummary(getDb());
  const today = todayISO();
  const canPay = can(user.role, "purchases.manage");
  return (
    <>
      <PageHeader
        title="Payables"
        description={`What you owe suppliers for goods already received, aged from the order date as of ${formatDate(s.asOf)}.`}
        actions={
          <>
            <ButtonLink href="/accounts/receivables" variant="secondary">
              Receivables
            </ButtonLink>
            <ButtonLink href="/accounts/cash-book" variant="secondary">
              Cash book
            </ButtonLink>
          </>
        }
      />
      <AgeingBar title="Total payable" total={s.total} buckets={s.buckets} hint={`On order, not yet received: ${formatINR(s.committed)}`} />

      <TableCard
        toolbar={
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-section text-ink">By supplier</h2>
            <ResultCount>
              {s.suppliers.length} supplier{s.suppliers.length === 1 ? "" : "s"}
            </ResultCount>
          </div>
        }
      >
        <Table>
          <THead>
            <TR>
              <TH>Supplier / order</TH>
              <TH>Order date</TH>
              <TH numeric>Billed</TH>
              <TH numeric>Paid</TH>
              <TH numeric>Outstanding</TH>
              <TH className="w-24" />
            </TR>
          </THead>
          <TBody>
            {s.suppliers.length === 0 && (
              <EmptyRow cols={6} icon={<Truck />} title="Nothing payable">
                All received orders are settled.
              </EmptyRow>
            )}
            {s.suppliers.map((sup) => (
              <Fragment key={sup.supplierId}>
                <TR className="bg-surface-2">
                  <TD colSpan={4}>
                    <Link href={`/procurement/suppliers/${sup.supplierId}`} className="inline-flex items-center gap-2.5">
                      <Avatar name={sup.name} size="xs" />
                      <span className="font-semibold text-ink hover:text-brand-700 hover:underline">{sup.name}</span>
                    </Link>
                    {sup.phone && <span className="ml-2 text-small text-muted">{sup.phone}</span>}
                  </TD>
                  <TD numeric className="font-semibold">
                    {formatINR(sup.outstanding)}
                  </TD>
                  <TD />
                </TR>
                {sup.orders.map((o) => (
                  <TR key={o.poId}>
                    <TD className="pl-10">
                      <Link href={`/procurement/orders/${o.poId}`} className="font-medium text-brand-700 hover:underline">
                        {o.no}
                      </Link>
                      <Badge tone={TONE[o.bucket]} className="ml-2">
                        {o.ageDays} days
                      </Badge>
                    </TD>
                    <TD className="whitespace-nowrap">{formatDate(o.date)}</TD>
                    <TD numeric>{formatINR(o.billed)}</TD>
                    <TD numeric>{formatINR(o.paid)}</TD>
                    <TD numeric>{formatINR(o.balance)}</TD>
                    <TD align="right">{canPay && <PayButton poId={o.poId} balance={o.balance} today={today} label="Pay" variant="secondary" size="sm" />}</TD>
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
