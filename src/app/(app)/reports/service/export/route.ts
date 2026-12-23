import { requirePerm } from "@/lib/auth";
import { parseRange } from "@/lib/dashboard/range";
import { getDb } from "@/lib/db";
import { csvResponse, rs, sectionsCsv } from "@/lib/reports/csv";
import { jobsByStatus, jobsByTechnician, jobsByType, serviceByMonth, serviceSummary } from "@/lib/reports/service";
import { STATUS_LABELS, TYPE_LABELS, type JobStatus, type JobType } from "@/lib/service/constants";
import { getPartsConsumption } from "@/lib/service/stats";

export async function GET(req: Request) {
  await requirePerm("reports.service");
  const url = new URL(req.url);
  const range = parseRange({ from: url.searchParams.get("from") ?? undefined, to: url.searchParams.get("to") ?? undefined });
  const db = getDb();
  const sum = serviceSummary(db, range);
  const csv = sectionsCsv(
    [
      {
        title: "Summary",
        header: ["Jobs opened", "Still open", "Jobs completed", "Labour (INR)", "Parts (INR)", "Revenue (INR)", "Avg turnaround (days)"],
        rows: [[sum.opened, sum.open, sum.completed, rs(sum.labour), rs(sum.parts), rs(sum.revenue), sum.avgTurnaround]],
      },
      { title: "Jobs by status", header: ["Status", "Jobs"], rows: jobsByStatus(db, range).map((r) => [STATUS_LABELS[r.label as JobStatus] ?? r.label, r.jobs]) },
      { title: "Jobs by type", header: ["Type", "Jobs"], rows: jobsByType(db, range).map((r) => [TYPE_LABELS[r.label as JobType] ?? r.label, r.jobs]) },
      {
        title: "Jobs by technician",
        header: ["Technician", "Jobs", "Open", "Completed", "Revenue (INR)"],
        rows: jobsByTechnician(db, range).map((t) => [t.technician, t.jobs, t.open, t.completed, rs(t.revenue)]),
      },
      {
        title: "Labour vs parts revenue by month",
        header: ["Month", "Jobs completed", "Labour (INR)", "Parts (INR)", "Total (INR)"],
        rows: serviceByMonth(db, range).map((m) => [m.month, m.completed, rs(m.labour), rs(m.parts), rs(m.revenue)]),
      },
      {
        title: "Parts consumption",
        header: ["Part", "Quantity", "Value at selling price (INR)"],
        rows: getPartsConsumption(db, range).map((p) => [p.name, p.qty, rs(p.value)]),
      },
    ],
    [["Service report"], ["From", range.from], ["To", range.to]],
  );
  return csvResponse(csv, `service-report-${range.from}-to-${range.to}.csv`);
}
