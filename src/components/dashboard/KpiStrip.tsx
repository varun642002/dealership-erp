import Link from "next/link";
import { Card } from "@/components/ui";
import { getReceivablesSummary } from "@/lib/accounts/receivables";
import { compactINR, pctChange } from "@/lib/dashboard/format";
import { lowStockCount, machinesInStock, openEnquiryStats, salesThisAndLastMonth, yieldNow } from "@/lib/dashboard/queries";
import { getDb } from "@/lib/db";
import { getOpenJobsCount } from "@/lib/service/stats";
import { stockTotals } from "@/lib/reports/inventory";
import { formatNumber } from "@/lib/money";
import { can, type Role } from "@/lib/permissions";
import { Delta } from "./Section";

type Kpi = { label: string; value: string; hint?: React.ReactNode; href?: string };

export async function KpiStrip({ role }: { role: Role }) {
  await yieldNow();
  const db = getDb();
  const kpis: Kpi[] = [];
  if (can(role, "reports.sales")) {
    const s = salesThisAndLastMonth(db);
    kpis.push({
      label: "Sales this month",
      value: compactINR(s.current.revenue),
      hint: (
        <>
          {s.current.invoices} invoice{s.current.invoices === 1 ? "" : "s"} · <Delta pct={pctChange(s.current.revenue, s.previous.revenue)} /> vs last month
        </>
      ),
      href: "/reports/sales",
    });
  }
  if (can(role, "catalog.edit")) {
    kpis.push({ label: "Stock value (at cost)", value: compactINR(stockTotals(db).costValue), hint: "active products", href: "/inventory/stock" });
  } else if (can(role, "catalog.view")) {
    kpis.push({ label: "Machines in stock", value: formatNumber(machinesInStock(db)), hint: "ready for sale", href: "/inventory/stock" });
  }
  if (can(role, "catalog.view")) {
    kpis.push({ label: "Low-stock items", value: formatNumber(lowStockCount(db)), hint: "at or below reorder level", href: "/inventory/low-stock" });
  }
  if (can(role, "service.view")) {
    kpis.push({ label: "Open job cards", value: formatNumber(getOpenJobsCount(db)), hint: "not yet completed", href: "/service/jobs" });
  }
  if (can(role, "enquiries.manage")) {
    const e = openEnquiryStats(db);
    kpis.push({ label: "Open enquiries", value: formatNumber(e.open), hint: `${e.followupsDue} follow-up${e.followupsDue === 1 ? "" : "s"} due`, href: "/followups" });
  }
  if (can(role, "payments.record")) {
    const r = getReceivablesSummary(db);
    kpis.push({ label: "Outstanding receivables", value: compactINR(r.total), hint: `${r.invoiceCount} unpaid invoice${r.invoiceCount === 1 ? "" : "s"}`, href: "/accounts/receivables" });
  }
  if (kpis.length === 0) return null;
  return (
    <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
      {kpis.slice(0, 6).map((k) => {
        const body = (
          <Card className="h-full p-4 transition-shadow hover:shadow-md">
            <p className="text-xs font-medium uppercase tracking-wide text-stone-500">{k.label}</p>
            <p className="mt-1 text-2xl font-semibold text-stone-900">{k.value}</p>
            {k.hint && <p className="mt-1 text-xs text-stone-500">{k.hint}</p>}
          </Card>
        );
        return k.href ? (
          <Link key={k.label} href={k.href} prefetch={false}>
            {body}
          </Link>
        ) : (
          <div key={k.label}>{body}</div>
        );
      })}
    </div>
  );
}
