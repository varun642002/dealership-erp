import { CalendarClock, CheckCircle2, Settings, Wrench } from "lucide-react";
import Link from "next/link";
import { BarChart } from "@/components/forecasting/BarChart";
import { Card, CardBody, CardHeader, EmptyRow, StatCard, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { compactINR, toLakh } from "@/lib/dashboard/format";
import { jobsCompletedThisMonth, openJobsByStatus } from "@/lib/dashboard/queries";
import { monthShortLabel } from "@/lib/dashboard/range";
import { yieldNow } from "@/lib/dashboard/queries";
import { getDb } from "@/lib/db";
import { formatNumber } from "@/lib/money";
import { can, type Role } from "@/lib/permissions";
import { STATUS_LABELS, type JobStatus } from "@/lib/service/constants";
import { listServiceDue } from "@/lib/service/queries";
import { getOpenJobsCount, getPartsConsumption, getServiceRevenueByMonth, getTechnicianWorkload } from "@/lib/service/stats";
import { addDays, todayISO } from "@/lib/dates";
import { HBarList } from "./HBarList";
import { SectionTitle } from "./Section";

export async function ServiceSection({ role }: { role: Role }) {
  await yieldNow();
  const db = getDb();
  const today = todayISO();
  const open = getOpenJobsCount(db);
  const done = jobsCompletedThisMonth(db, today);
  const overdue = listServiceDue(db, { scope: "overdue" }, today).length;
  const soon = listServiceDue(db, { scope: "soon" }, today).length;
  const byStatus = openJobsByStatus(db);
  const workload = getTechnicianWorkload(db);
  const parts = getPartsConsumption(db, { from: addDays(today, -90), to: today }).slice(0, 8);
  const revenue = can(role, "reports.service") ? getServiceRevenueByMonth(db, 12) : null;

  return (
    <section className="mb-12">
      <SectionTitle
        id="service"
        title="Service"
        description="Job cards, technicians and spare-parts use."
        action={
          can(role, "reports.service") ? (
            <Link href="/reports/service" className="text-sm font-medium text-brand-700 hover:underline">
              Service report
            </Link>
          ) : undefined
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={<Wrench />} iconTone="earth" label="Open job cards" value={open} hint={byStatus.map((s) => `${s.n} ${STATUS_LABELS[s.status as JobStatus]?.toLowerCase() ?? s.status}`).join(", ") || "none open"} />
        <StatCard icon={<CheckCircle2 />} label="Completed this month" value={done} hint="completed or delivered" />
        <StatCard icon={<CalendarClock />} iconTone="warning" label="Pending services" value={overdue + soon} hint={`${overdue} overdue, ${soon} due within 30 days`} />
        <StatCard icon={<Settings />} iconTone="info" label="Parts used, 90 days" value={formatNumber(parts.reduce((s, p) => s + p.qty, 0))} hint={`${parts.length} part${parts.length === 1 ? "" : "s"} listed`} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Technician workload" />
          <Table>
            <THead>
              <TR className="hover:bg-transparent">
                <TH>Technician</TH>
                <TH className="text-right">Open</TH>
                <TH className="text-right">Completed</TH>
              </TR>
            </THead>
            <TBody>
              {workload.length === 0 && <EmptyRow cols={3}>No technicians yet.</EmptyRow>}
              {workload.map((t) => (
                <TR key={t.technicianId}>
                  <TD>{t.name}</TD>
                  <TD className="text-right tabular-nums">{t.open}</TD>
                  <TD className="text-right tabular-nums">{t.completed}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
        <Card>
          <CardHeader title="Parts consumption (last 90 days)" />
          <CardBody>
            <HBarList color="#a8793f" empty="No parts used on job cards recently." items={parts.map((p) => ({ label: p.name, value: p.qty, text: `${p.qty} pcs` }))} />
          </CardBody>
        </Card>
        {revenue && (
          <Card className="lg:col-span-2">
            <CardHeader title="Service revenue by month (Rs lakh, labour + parts)" />
            <CardBody>
              <BarChart
                ariaLabel="Service revenue per month in lakh rupees"
                bars={revenue.map((m) => ({ label: monthShortLabel(m.month), value: toLakh(m.total), title: `${monthShortLabel(m.month)}: ${compactINR(m.total)} (labour ${compactINR(m.labour)}, parts ${compactINR(m.parts)})` }))}
              />
            </CardBody>
          </Card>
        )}
      </div>
    </section>
  );
}
