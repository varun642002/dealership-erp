import { AlertOctagon, CheckCircle2, Clock, TrendingUp } from "lucide-react";
import Link from "next/link";
import { BarChart } from "@/components/forecasting/BarChart";
import { Badge, Card, CardBody, CardHeader, EmptyRow, StatCard, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { yieldNow } from "@/lib/dashboard/queries";
import { getDb } from "@/lib/db";
import { monthLabel, todayString } from "@/lib/forecasting/months";
import { getCategoryForecasts } from "@/lib/forecasting/summary";
import { formatNumber } from "@/lib/money";
import { can, type Role } from "@/lib/permissions";
import { getReorderSummary } from "@/lib/reorder/recommendations";
import { SectionTitle } from "./Section";

const HORIZON = 3;
const n1 = (v: number) => formatNumber(v, 1);

export async function ForecastSection({ role }: { role: Role }) {
  await yieldNow();
  const db = getDb();
  const asOf = todayString();
  const rows = getCategoryForecasts(db, { asOf, horizon: HORIZON });
  const withData = rows.filter((r) => r.model);
  const months = withData[0]?.months ?? [];
  const showReorder = can(role, "reorder.view");
  const reorder = showReorder ? getReorderSummary(db, { asOf }) : null;
  const totalUnits = withData.reduce((s, r) => s + r.total, 0);

  return (
    <section className="mb-12">
      <SectionTitle
        id="forecast"
        title="Demand forecast"
        description={`Next ${HORIZON} months of unit demand per category${months.length ? ` (${monthLabel(months[0])} to ${monthLabel(months[months.length - 1])})` : ""}.`}
        action={
          <div className="flex gap-4 text-sm font-medium text-brand-700">
            <Link href="/forecasting" className="hover:underline">
              Forecasting
            </Link>
            {showReorder && (
              <Link href="/reorder" className="hover:underline">
                Reorder planning
              </Link>
            )}
          </div>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={<TrendingUp />} label="Forecast units" value={formatNumber(totalUnits)} hint={`${withData.length} of ${rows.length} categories have enough history`} />
        {reorder && (
          <>
            <StatCard icon={<AlertOctagon />} iconTone="danger" label={<TrafficLabel color="bg-danger" text="Critical" />} value={<span className="text-danger-ink">{reorder.critical}</span>} hint="order now" />
            <StatCard icon={<Clock />} iconTone="warning" label={<TrafficLabel color="bg-warning" text="Reorder soon" />} value={<span className="text-warning-ink">{reorder.reorderSoon}</span>} hint="below target stock" />
            <StatCard icon={<CheckCircle2 />} label={<TrafficLabel color="bg-success" text="Sufficient" />} value={<span className="text-success-ink">{reorder.sufficient}</span>} hint="covered by stock and open orders" />
          </>
        )}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title={`Forecast units, next ${HORIZON} months`} />
          <CardBody>
            <BarChart
              ariaLabel="Forecast units per category"
              bars={withData.map((r) => ({
                label: r.category.length > 9 ? r.category.slice(0, 8) + "." : r.category,
                value: r.total,
                color: r.kind === "machine" ? "#127a4b" : "#a8793f",
                title: `${r.category}: ${n1(r.total)} units`,
              }))}
              legend={[
                { label: "Machinery", color: "#127a4b" },
                { label: "Spare parts", color: "#a8793f" },
              ]}
            />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Forecast per category" />
          <Table>
            <THead>
              <TR className="hover:bg-transparent">
                <TH>Category</TH>
                {months.map((m) => (
                  <TH key={m} className="text-right">
                    {monthLabel(m)}
                  </TH>
                ))}
                <TH className="text-right">Total</TH>
                <TH>Model</TH>
              </TR>
            </THead>
            <TBody>
              {rows.length === 0 && <EmptyRow cols={5}>No categories.</EmptyRow>}
              {rows.map((r) => (
                <TR key={r.categoryId}>
                  <TD>{r.category}</TD>
                  {months.map((_, i) => (
                    <TD key={i} className="text-right tabular-nums">
                      {r.model ? n1(r.forecast[i]) : "-"}
                    </TD>
                  ))}
                  <TD className="text-right font-medium tabular-nums">{r.model ? n1(r.total) : "-"}</TD>
                  <TD>{r.model ? <Badge tone="neutral" dot={false}>{r.modelLabel}</Badge> : <span className="text-label text-faint">not enough data</span>}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      </div>
    </section>
  );
}

function TrafficLabel({ color, text }: { color: string; text: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`inline-block size-2 rounded-full ${color}`} />
      {text}
    </span>
  );
}
