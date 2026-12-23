import Link from "next/link";
import { Fragment } from "react";
import { PayButton } from "@/components/procurement/PayButton";
import { Badge, ButtonLink, Card, EmptyRow, PageHeader, StatCard, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { AGEING_BUCKETS, getPayablesSummary, type AgeingBucket } from "@/lib/accounts";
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
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard label="Total payable" value={formatINR(s.total)} hint={`On order, not yet received: ${formatINR(s.committed)}`} />
        {AGEING_BUCKETS.map((b) => (
          <StatCard key={b} label={`${b} days`} value={<span className={b === "90+" && s.buckets[b] > 0 ? "text-red-700" : ""}>{formatINR(s.buckets[b])}</span>} />
        ))}
      </div>

      <Card>
        <Table>
          <THead>
            <TR>
              <TH>Supplier / order</TH>
              <TH>Order date</TH>
              <TH className="text-right">Billed</TH>
              <TH className="text-right">Paid</TH>
              <TH className="text-right">Outstanding</TH>
              <TH />
            </TR>
          </THead>
          <TBody>
            {s.suppliers.length === 0 && <EmptyRow cols={6}>Nothing payable. All received orders are settled.</EmptyRow>}
            {s.suppliers.map((sup) => (
              <Fragment key={sup.supplierId}>
                <TR className="bg-stone-50/60">
                  <TD colSpan={4}>
                    <Link href={`/procurement/suppliers/${sup.supplierId}`} className="font-semibold text-stone-900 hover:underline">
                      {sup.name}
                    </Link>
                    {sup.phone && <span className="ml-2 text-xs text-stone-500">{sup.phone}</span>}
                  </TD>
                  <TD className="text-right font-semibold">{formatINR(sup.outstanding)}</TD>
                  <TD />
                </TR>
                {sup.orders.map((o) => (
                  <TR key={o.poId}>
                    <TD className="pl-8 text-sm">
                      <Link href={`/procurement/orders/${o.poId}`} className="font-medium text-brand-700 hover:underline">
                        {o.no}
                      </Link>
                      <Badge tone={TONE[o.bucket]} className="ml-2">
                        {o.ageDays} days
                      </Badge>
                    </TD>
                    <TD>{formatDate(o.date)}</TD>
                    <TD className="text-right">{formatINR(o.billed)}</TD>
                    <TD className="text-right">{formatINR(o.paid)}</TD>
                    <TD className="text-right">{formatINR(o.balance)}</TD>
                    <TD className="text-right">
                      {canPay && <PayButton poId={o.poId} balance={o.balance} today={today} label="Pay" variant="secondary" size="sm" />}
                    </TD>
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
