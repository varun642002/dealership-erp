import { AlertTriangle, Boxes, HandCoins, IndianRupee, MessageSquare, Tractor, Wrench } from "lucide-react";
import { StatCard, type Tone } from "@/components/ui";
import { getReceivablesSummary } from "@/lib/accounts/receivables";
import { compactINR, pctChange } from "@/lib/dashboard/format";
import { lowStockCount, machinesInStock, openEnquiryStats, salesThisAndLastMonth, yieldNow } from "@/lib/dashboard/queries";
import { getDb } from "@/lib/db";
import { getOpenJobsCount } from "@/lib/service/stats";
import { stockTotals } from "@/lib/reports/inventory";
import { formatNumber } from "@/lib/money";
import { can, type Role } from "@/lib/permissions";

type Kpi = {
  label: string;
  value: string;
  hint?: React.ReactNode;
  href?: string;
  icon: React.ReactNode;
  tone: Tone;
  delta?: number | null;
};

export async function KpiStrip({ role }: { role: Role }) {
  await yieldNow();
  const db = getDb();
  const kpis: Kpi[] = [];
  if (can(role, "reports.sales")) {
    const s = salesThisAndLastMonth(db);
    kpis.push({
      label: "Sales this month",
      value: compactINR(s.current.revenue),
      hint: `${s.current.invoices} invoice${s.current.invoices === 1 ? "" : "s"} vs last month`,
      delta: pctChange(s.current.revenue, s.previous.revenue),
      href: "/reports/sales",
      icon: <IndianRupee />,
      tone: "success",
    });
  }
  if (can(role, "catalog.edit")) {
    kpis.push({ label: "Stock value (at cost)", value: compactINR(stockTotals(db).costValue), hint: "active products", href: "/inventory/stock", icon: <Boxes />, tone: "info" });
  } else if (can(role, "catalog.view")) {
    kpis.push({ label: "Machines in stock", value: formatNumber(machinesInStock(db)), hint: "ready for sale", href: "/inventory/stock", icon: <Tractor />, tone: "info" });
  }
  if (can(role, "catalog.view")) {
    kpis.push({ label: "Low-stock items", value: formatNumber(lowStockCount(db)), hint: "at or below reorder level", href: "/inventory/low-stock", icon: <AlertTriangle />, tone: "warning" });
  }
  if (can(role, "service.view")) {
    kpis.push({ label: "Open job cards", value: formatNumber(getOpenJobsCount(db)), hint: "not yet completed", href: "/service/jobs", icon: <Wrench />, tone: "earth" });
  }
  if (can(role, "enquiries.manage")) {
    const e = openEnquiryStats(db);
    kpis.push({ label: "Open enquiries", value: formatNumber(e.open), hint: `${e.followupsDue} follow-up${e.followupsDue === 1 ? "" : "s"} due`, href: "/followups", icon: <MessageSquare />, tone: "info" });
  }
  if (can(role, "payments.record")) {
    const r = getReceivablesSummary(db);
    kpis.push({ label: "Outstanding receivables", value: compactINR(r.total), hint: `${r.invoiceCount} unpaid invoice${r.invoiceCount === 1 ? "" : "s"}`, href: "/accounts/receivables", icon: <HandCoins />, tone: "danger" });
  }
  if (kpis.length === 0) return null;
  return (
    <div className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-6">
      {kpis.slice(0, 6).map((k) => (
        <StatCard key={k.label} label={k.label} value={k.value} hint={k.hint} href={k.href} icon={k.icon} iconTone={k.tone} delta={k.delta} />
      ))}
    </div>
  );
}
