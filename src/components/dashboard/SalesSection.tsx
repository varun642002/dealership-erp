import { CalendarDays, IndianRupee, Package, Tractor } from "lucide-react";
import { BarChart } from "@/components/forecasting/BarChart";
import { LineChart } from "@/components/forecasting/LineChart";
import { Card, CardBody, CardHeader, EmptyRow, StatCard, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { compactINR, movingAverage, pctChange, toLakh } from "@/lib/dashboard/format";
import { monthShortLabel, monthStartBack } from "@/lib/dashboard/range";
import { yieldNow } from "@/lib/dashboard/queries";
import { getDb } from "@/lib/db";
import { todayISO } from "@/lib/dates";
import { formatNumber } from "@/lib/money";
import { salesByCategory, salesByMonth, salesByProduct } from "@/lib/reports/sales";
import { HBarList } from "./HBarList";
import { SectionTitle } from "./Section";

export async function SalesSection() {
  await yieldNow();
  const db = getDb();
  const today = todayISO();
  const range = { from: monthStartBack(today, 11), to: today };
  const months = salesByMonth(db, range);
  const labels = months.map((m) => monthShortLabel(m.month));
  const revenue = months.map((m) => m.revenue);
  const avg = movingAverage(revenue, 3);
  const products = salesByProduct(db, range, { limit: 8 });
  const categories = salesByCategory(db, range);
  const machinery = salesByProduct(db, range, { kind: "machine", limit: 6, orderBy: "units" });
  const total = revenue.reduce((a, b) => a + b, 0);
  const units = months.reduce((a, m) => a + m.units, 0);
  const last = months[months.length - 1];
  const prev = months[months.length - 2];

  return (
    <section className="mb-12">
      <SectionTitle id="sales" title="Sales" description="Last 12 months, invoice totals including GST (cancelled invoices excluded)." />
      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={<IndianRupee />} label="Sales, 12 months" value={compactINR(total)} hint={`${formatNumber(months.reduce((a, m) => a + m.invoices, 0))} invoices`} />
        <StatCard icon={<Package />} iconTone="info" label="Units sold" value={formatNumber(units)} hint="machines and spare parts" />
        <StatCard icon={<CalendarDays />} iconTone="warning" label="This month" value={compactINR(last?.revenue ?? 0)} delta={pctChange(last?.revenue ?? 0, prev?.revenue ?? 0)} hint="vs last month" />
        <StatCard icon={<Tractor />} iconTone="earth" label="Top machine" value={<span className="block truncate text-[18px] leading-8">{machinery[0]?.name ?? "-"}</span>} hint={machinery[0] ? `${machinery[0].units} units sold` : undefined} />
      </div>
      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Monthly sales (Rs lakh)" />
          <CardBody>
            <BarChart ariaLabel="Monthly sales in lakh rupees" bars={months.map((m, i) => ({ label: labels[i], value: toLakh(m.revenue), title: `${labels[i]}: ${compactINR(m.revenue)}`, highlight: i === months.length - 1 }))} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Sales trend (Rs lakh)" />
          <CardBody>
            <LineChart
              ariaLabel="Sales trend with 3-month moving average"
              labels={labels}
              series={[
                { name: "Monthly sales", color: "#127a4b", values: revenue.map(toLakh), markers: true },
                { name: "3-month average", color: "#d9930d", values: avg.map(toLakh), dashed: true },
              ]}
            />
          </CardBody>
        </Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title="Product-wise sales" />
          <CardBody>
            <HBarList items={products.map((p) => ({ label: p.name, value: p.revenue, text: compactINR(p.revenue), hint: `${p.units} units` }))} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Category-wise sales" />
          <CardBody>
            <HBarList color="#a8793f" items={categories.map((c) => ({ label: c.category, value: c.revenue, text: compactINR(c.revenue), hint: `${c.units} units` }))} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Top-selling machinery" />
          <Table>
            <THead>
              <TR className="hover:bg-transparent">
                <TH>Machine</TH>
                <TH className="text-right">Units</TH>
                <TH className="text-right">Sales</TH>
              </TR>
            </THead>
            <TBody>
              {machinery.length === 0 && <EmptyRow cols={3}>No machinery sold yet.</EmptyRow>}
              {machinery.map((m) => (
                <TR key={m.productId}>
                  <TD className="max-w-[12rem] truncate">{m.name}</TD>
                  <TD className="text-right tabular-nums">{m.units}</TD>
                  <TD className="text-right tabular-nums">{compactINR(m.revenue)}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      </div>
    </section>
  );
}
