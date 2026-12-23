import Link from "next/link";
import { ArrowRight, CheckCircle2, PackageCheck, Wrench } from "lucide-react";
import { Card, DeltaChip, EmptyState, ProgressBar, StatusBadge } from "@/components/ui";
import { AreaChart } from "./AreaChart";
import { getReceivablesSummary } from "@/lib/accounts/receivables";
import { compactINR, pctChange, toLakh } from "@/lib/dashboard/format";
import { jobsCompletedThisMonth, openJobsByStatus, yieldNow } from "@/lib/dashboard/queries";
import { monthShortLabel, monthStartBack } from "@/lib/dashboard/range";
import { todayISO } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { getLowStock } from "@/lib/inventory/queries";
import { formatNumber } from "@/lib/money";
import { todayString } from "@/lib/forecasting/months";
import { getReorderSummary } from "@/lib/reorder/recommendations";
import { salesByMonth } from "@/lib/reports/sales";
import { STATUS_LABELS, type JobStatus } from "@/lib/service/constants";

function ViewAll({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="group inline-flex items-center gap-1 text-small font-medium text-brand-700 hover:text-brand-800">
      {children}
      <ArrowRight size={13} className="transition-transform duration-150 group-hover:translate-x-0.5" />
    </Link>
  );
}

export async function RevenueCard() {
  await yieldNow();
  const db = getDb();
  const today = todayISO();
  const months = salesByMonth(db, { from: monthStartBack(today, 11), to: today });
  const revenue = months.map((m) => m.revenue);
  const total = revenue.reduce((a, b) => a + b, 0);
  const last = months[months.length - 1];
  const prev = months[months.length - 2];
  const avg = months.length ? total / months.length : 0;
  const best = months.reduce((b, m) => (m.revenue > (b?.revenue ?? -1) ? m : b), months[0]);
  return (
    <Card
      className="lg:col-span-2"
      title="Revenue"
      description="Invoice totals including GST, last 12 months"
      actions={<ViewAll href="/reports/sales">Sales report</ViewAll>}
    >
      <div className="mb-4 flex flex-wrap items-end gap-x-8 gap-y-3">
        <div>
          <p className="text-small text-muted">12-month total</p>
          <p className="text-kpi tnum text-ink">{compactINR(total)}</p>
        </div>
        <div>
          <p className="text-small text-muted">Monthly average</p>
          <p className="text-[18px] font-semibold tracking-tight tnum text-ink">{compactINR(avg)}</p>
        </div>
        {best && best.revenue > 0 && (
          <div className="hidden sm:block">
            <p className="text-small text-muted">Best month</p>
            <p className="text-[18px] font-semibold tracking-tight tnum text-ink">
              {monthShortLabel(best.month)} <span className="text-body font-normal text-muted">{compactINR(best.revenue)}</span>
            </p>
          </div>
        )}
        <div className="ml-auto flex items-center gap-2 text-small text-muted">
          <DeltaChip pct={pctChange(last?.revenue ?? 0, prev?.revenue ?? 0)} /> vs last month
        </div>
      </div>
      <AreaChart
        ariaLabel="Monthly revenue, last 12 months, in lakh rupees"
        labels={months.map((m) => monthShortLabel(m.month))}
        values={months.map((m) => toLakh(m.revenue))}
        tips={months.map((m) => `${compactINR(m.revenue)} · ${m.invoices} invoice${m.invoices === 1 ? "" : "s"}`)}
        height={300}
      />
    </Card>
  );
}

const DONUT = [
  { key: "critical", label: "Critical", note: "order now", color: "#d64557", dot: "bg-danger" },
  { key: "reorderSoon", label: "Reorder soon", note: "below target", color: "#d9930d", dot: "bg-warning" },
  { key: "sufficient", label: "Sufficient", note: "covered", color: "#1c9565", dot: "bg-success" },
] as const;

export async function ReorderCard() {
  await yieldNow();
  const db = getDb();
  const s = getReorderSummary(db, { asOf: todayString() });
  const parts = DONUT.map((d) => ({ ...d, n: s[d.key] }));
  const total = parts.reduce((a, p) => a + p.n, 0);
  const R = 52;
  const C = 2 * Math.PI * R;
  const gap = total > 0 && parts.filter((p) => p.n > 0).length > 1 ? 5 : 0;
  const starts = parts.map((_, i) => parts.slice(0, i).reduce((a, q) => a + (q.n / (total || 1)) * C, 0));
  return (
    <Card className="flex flex-col" title="Reorder status" padding="none" description="From the demand forecast" actions={<ViewAll href="/reorder">Plan</ViewAll>}>
      {total === 0 ? (
        <EmptyState compact icon={<PackageCheck />} title="Nothing to plan yet" description="Reorder status appears once products have sales history." />
      ) : (
        <div className="flex flex-1 flex-col items-center gap-5 p-5 sm:flex-row lg:flex-col lg:justify-center xl:flex-row">
          <svg viewBox="0 0 140 140" className="size-36 shrink-0" role="img" aria-label={`${s.critical} critical, ${s.reorderSoon} reorder soon, ${s.sufficient} sufficient`}>
            <circle cx="70" cy="70" r={R} fill="none" stroke="#f0f2ed" strokeWidth="14" />
            {parts.map((p, i) => {
              if (p.n === 0) return null;
              const len = (p.n / total) * C;
              return (
                <circle
                  key={p.key}
                  cx="70"
                  cy="70"
                  r={R}
                  fill="none"
                  stroke={p.color}
                  strokeWidth="14"
                  strokeLinecap="butt"
                  strokeDasharray={`${Math.max(0, len - gap)} ${C - Math.max(0, len - gap)}`}
                  strokeDashoffset={-starts[i]}
                  transform="rotate(-90 70 70)"
                />
              );
            })}
            <text x="70" y="68" textAnchor="middle" fontSize="26" fontWeight="600" fill="#161c17" style={{ fontVariantNumeric: "tabular-nums", letterSpacing: "-0.03em" }}>
              {total}
            </text>
            <text x="70" y="85" textAnchor="middle" fontSize="10.5" fill="#687064">
              products
            </text>
          </svg>
          <ul className="w-full min-w-0 flex-1 space-y-2.5">
            {parts.map((p) => (
              <li key={p.key} className="flex items-center gap-3">
                <span className={`size-2.5 shrink-0 rounded-full ${p.dot}`} />
                <span className="min-w-0 flex-1">
                  <span className="block text-body font-medium leading-tight text-ink">{p.label}</span>
                  <span className="block text-label text-muted">{p.note}</span>
                </span>
                <span className="text-[18px] font-semibold tracking-tight tnum text-ink">{p.n}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

export async function LowStockCard() {
  await yieldNow();
  const db = getDb();
  const low = getLowStock(db);
  return (
    <Card title="Low stock" padding="none" description={low.length ? `${low.length} item${low.length === 1 ? "" : "s"} at or below reorder level` : undefined} actions={<ViewAll href="/inventory/low-stock">View all</ViewAll>}>
      {low.length === 0 ? (
        <EmptyState compact icon={<CheckCircle2 />} title="Stock levels look healthy" description="Nothing is below its reorder level." />
      ) : (
        <ul className="divide-y divide-line-soft">
          {low.slice(0, 5).map((p) => {
            const critical = p.stock_qty <= p.safety_stock;
            return (
              <li key={p.id} className="px-5 py-3">
                <div className="flex items-center justify-between gap-3">
                  <p className="min-w-0 truncate text-body font-medium text-ink" title={p.name}>
                    {p.name}
                  </p>
                  <span className="shrink-0 text-small tnum text-muted">
                    <span className={critical ? "font-semibold text-danger-ink" : "font-semibold text-warning-ink"}>{p.stock_qty}</span> / {p.reorder_level}
                  </span>
                </div>
                <ProgressBar className="mt-2" size="sm" tone={critical ? "danger" : "warning"} value={p.stock_qty} max={Math.max(p.reorder_level, 1)} label={`${p.name} stock against reorder level`} />
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

const AGEING = [
  { key: "0-30", label: "0-30 days", color: "#1c9565" },
  { key: "31-60", label: "31-60 days", color: "#2a8b98" },
  { key: "61-90", label: "61-90 days", color: "#d9930d" },
  { key: "90+", label: "Over 90 days", color: "#d64557" },
] as const;

export async function AgeingCard() {
  await yieldNow();
  const db = getDb();
  const r = getReceivablesSummary(db);
  return (
    <Card title="Receivables ageing" padding="none" description={`${r.invoiceCount} unpaid invoice${r.invoiceCount === 1 ? "" : "s"}`} actions={<ViewAll href="/accounts/receivables">Details</ViewAll>}>
      <div className="p-5">
        <p className="text-kpi tnum text-ink">{compactINR(r.total)}</p>
        <p className="text-small text-muted">outstanding in total</p>
        {r.total > 0 ? (
          <div className="mt-4 flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full" role="img" aria-label="Outstanding amount by age">
            {AGEING.map((a) => (
              <span key={a.key} style={{ width: `${(r.buckets[a.key] / r.total) * 100}%`, background: a.color }} className="min-w-[3px] first:rounded-l-full last:rounded-r-full" />
            ))}
          </div>
        ) : (
          <div className="mt-4 h-2.5 rounded-full bg-stone-100" />
        )}
        <ul className="mt-4 space-y-2">
          {AGEING.map((a) => (
            <li key={a.key} className="flex items-center gap-2.5 text-body">
              <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: a.color }} />
              <span className="flex-1 text-muted">{a.label}</span>
              <span className="font-medium tnum text-ink">{compactINR(r.buckets[a.key])}</span>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}

export async function ServiceQueueCard() {
  await yieldNow();
  const db = getDb();
  const byStatus = openJobsByStatus(db);
  const done = jobsCompletedThisMonth(db, todayISO());
  const open = byStatus.reduce((a, s) => a + s.n, 0);
  return (
    <Card title="Service queue" padding="none" description={`${formatNumber(done)} completed this month`} actions={<ViewAll href="/service/jobs">Job cards</ViewAll>}>
      {open === 0 ? (
        <EmptyState compact icon={<Wrench />} title="No open job cards" description="New service jobs will show up here." />
      ) : (
        <ul className="space-y-3.5 p-5">
          {byStatus.map((s) => (
            <li key={s.status}>
              <div className="mb-1.5 flex items-center justify-between gap-3">
                <StatusBadge status={s.status} scope="job" label={STATUS_LABELS[s.status as JobStatus] ?? s.status} />
                <span className="text-body font-semibold tnum text-ink">{s.n}</span>
              </div>
              <ProgressBar size="sm" tone="info" value={s.n} max={open} label={`${s.status} share of open job cards`} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
