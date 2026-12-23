import Link from "next/link";
import { BarChart } from "@/components/forecasting/BarChart";
import { LineChart } from "@/components/forecasting/LineChart";
import { Card, CardBody, CardHeader, StatCard } from "@/components/ui";
import { monthlyFinancials } from "@/lib/accounts/financials";
import { getPayablesSummary } from "@/lib/accounts/payables";
import { getReceivablesSummary } from "@/lib/accounts/receivables";
import { compactINR, toLakh } from "@/lib/dashboard/format";
import { monthShortLabel } from "@/lib/dashboard/range";
import { yieldNow } from "@/lib/dashboard/queries";
import { getDb } from "@/lib/db";
import { profitOf, sumFinancials } from "@/lib/reports/financial";
import { SectionTitle } from "./Section";

export async function FinancialSection() {
  await yieldNow();
  const db = getDb();
  const rows = monthlyFinancials(db, { months: 12 });
  const t = sumFinancials(rows);
  const recv = getReceivablesSummary(db);
  const pay = getPayablesSummary(db);
  const labels = rows.map((r) => monthShortLabel(r.month));

  return (
    <section className="mb-10">
      <SectionTitle
        id="financial"
        title="Financial summary"
        description="Last 12 months. Profit = sales (excl. GST) - purchase cost - expenses (service revenue is reported separately)."
        action={
          <Link href="/reports/financial" className="text-sm font-medium text-brand-700 hover:underline">
            Financial report
          </Link>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Sales (incl. GST)" value={compactINR(t.sales)} hint={`${compactINR(t.salesExGst)} excl. GST`} />
        <StatCard label="Purchase cost" value={compactINR(t.purchaseCost)} hint="received purchase orders" />
        <StatCard label="Service revenue" value={compactINR(t.serviceRevenue)} hint="completed job cards" />
        <StatCard label="Spare-parts revenue" value={compactINR(t.partsRevenue)} hint="part lines on invoices" />
        <StatCard label="Outstanding receivables" value={compactINR(recv.total)} hint={`${recv.invoiceCount} unpaid invoices`} />
        <StatCard label="Payables" value={compactINR(pay.total)} hint={`${compactINR(pay.committed)} on order, not received`} />
        <StatCard label="Expenses" value={compactINR(t.expenses)} />
        <StatCard label="Profit" value={<span className={t.profit >= 0 ? "text-brand-700" : "text-red-700"}>{compactINR(t.profit)}</span>} hint="sales excl. GST - purchases - expenses" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Sales, purchases and expenses (Rs lakh)" />
          <CardBody>
            <LineChart
              ariaLabel="Monthly sales, purchase cost and expenses"
              labels={labels}
              series={[
                { name: "Sales", color: "#478a38", values: rows.map((r) => toLakh(r.sales)) },
                { name: "Purchase cost", color: "#0284c7", values: rows.map((r) => toLakh(r.purchaseCost)) },
                { name: "Expenses", color: "#dc2626", values: rows.map((r) => toLakh(r.expenses)), dashed: true },
              ]}
            />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Monthly profit (Rs lakh)" />
          <CardBody>
            <BarChart
              ariaLabel="Monthly profit in lakh rupees"
              bars={rows.map((r, i) => {
                const p = profitOf(r);
                return { label: labels[i], value: toLakh(p), color: p >= 0 ? "#478a38" : "#dc2626", title: `${labels[i]}: ${compactINR(p)}` };
              })}
              legend={[
                { label: "Profit", color: "#478a38" },
                { label: "Loss (shown as 0)", color: "#dc2626" },
              ]}
            />
          </CardBody>
        </Card>
      </div>
    </section>
  );
}
