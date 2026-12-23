import { RangeFilter, ReportTable } from "@/components/dashboard/ReportParts";
import { Badge, PageHeader, StatCard } from "@/components/ui";
import { requirePerm } from "@/lib/auth";
import { compactINR } from "@/lib/dashboard/format";
import { monthShortLabel, parseRange } from "@/lib/dashboard/range";
import { getDb } from "@/lib/db";
import { formatINR, formatNumber } from "@/lib/money";
import { STATUS_LABELS, STATUS_TONES, TYPE_LABELS, type JobStatus, type JobType } from "@/lib/service/constants";
import { getPartsConsumption } from "@/lib/service/stats";
import { jobsByStatus, jobsByTechnician, jobsByType, serviceByMonth, serviceSummary } from "@/lib/reports/service";

export const metadata = { title: "Service report" };

export default async function ServiceReportPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  await requirePerm("reports.service");
  const range = parseRange(await searchParams);
  const db = getDb();
  const sum = serviceSummary(db, range);
  const byStatus = jobsByStatus(db, range);
  const byType = jobsByType(db, range);
  const byTech = jobsByTechnician(db, range);
  const byMonth = serviceByMonth(db, range);
  const parts = getPartsConsumption(db, range);

  return (
    <>
      <PageHeader title="Service report" description="Jobs are counted by the date the job card was opened; revenue by completion date." />
      <RangeFilter id="svr" range={range} exportBase="/reports/service/export" />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Jobs opened" value={formatNumber(sum.opened)} hint={`${sum.open} still open`} />
        <StatCard label="Jobs completed" value={formatNumber(sum.completed)} />
        <StatCard label="Service revenue" value={compactINR(sum.revenue)} hint={`labour ${compactINR(sum.labour)}, parts ${compactINR(sum.parts)}`} />
        <StatCard label="Avg turnaround" value={sum.avgTurnaround === null ? "-" : `${sum.avgTurnaround} days`} hint="opened to completed" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <ReportTable
          title="Jobs by status"
          cols={[{ header: "Status" }, { header: "Jobs", right: true }]}
          rows={byStatus.map((r) => [<Badge key={r.label} tone={STATUS_TONES[r.label as JobStatus] ?? "gray"}>{STATUS_LABELS[r.label as JobStatus] ?? r.label}</Badge>, r.jobs])}
          foot={["Total", sum.opened]}
        />
        <ReportTable
          title="Jobs by type"
          cols={[{ header: "Type" }, { header: "Jobs", right: true }]}
          rows={byType.map((r) => [TYPE_LABELS[r.label as JobType] ?? r.label, r.jobs])}
          foot={["Total", sum.opened]}
        />
        <ReportTable
          title="Jobs by technician"
          cols={[{ header: "Technician" }, { header: "Jobs", right: true }, { header: "Open", right: true }, { header: "Completed", right: true }, { header: "Revenue", right: true }]}
          rows={byTech.map((t) => [t.technician, t.jobs, t.open, t.completed, formatINR(t.revenue)])}
        />
        <ReportTable
          title="Labour vs parts revenue by month"
          cols={[{ header: "Month" }, { header: "Jobs", right: true }, { header: "Labour", right: true }, { header: "Parts", right: true }, { header: "Total", right: true }]}
          rows={byMonth.map((m) => [monthShortLabel(m.month), m.completed, formatINR(m.labour), formatINR(m.parts), formatINR(m.revenue)])}
          foot={["Total", sum.completed, formatINR(sum.labour), formatINR(sum.parts), formatINR(sum.revenue)]}
        />
      </div>
      <ReportTable
        className="mt-6"
        title="Parts consumption"
        cols={[{ header: "Part" }, { header: "Quantity", right: true }, { header: "Value at selling price", right: true }]}
        rows={parts.map((p) => [p.name, formatNumber(p.qty), formatINR(p.value)])}
        empty="No parts used on job cards opened in this period."
      />
    </>
  );
}
