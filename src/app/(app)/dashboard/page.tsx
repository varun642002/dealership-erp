import { Suspense } from "react";
import { Plus } from "lucide-react";
import { createLinksFor } from "@/components/layout/nav";
import { FinancialSection } from "@/components/dashboard/FinancialSection";
import { ForecastSection } from "@/components/dashboard/ForecastSection";
import { InventorySection } from "@/components/dashboard/InventorySection";
import { KpiStrip } from "@/components/dashboard/KpiStrip";
import { AgeingCard, LowStockCard, ReorderCard, RevenueCard, ServiceQueueCard } from "@/components/dashboard/Overview";
import { SalesSection } from "@/components/dashboard/SalesSection";
import { SectionSkeleton } from "@/components/dashboard/Section";
import { ServiceSection } from "@/components/dashboard/ServiceSection";
import { Badge, ButtonLink, CardSkeleton, StatCardSkeleton } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { greetingFor, longDate } from "@/lib/dashboard/greeting";
import { can, ROLE_LABELS, type Perm } from "@/lib/permissions";

export const metadata = { title: "Dashboard" };

const SECTIONS: { id: string; label: string; perm: Perm }[] = [
  { id: "sales", label: "Sales", perm: "reports.sales" },
  { id: "inventory", label: "Inventory", perm: "reports.stock" },
  { id: "service", label: "Service", perm: "service.view" },
  { id: "forecast", label: "Forecast", perm: "forecast.view" },
  { id: "financial", label: "Financial", perm: "reports.financial" },
];

const QUICK = ["Invoice", "Enquiry", "Job card", "Quotation", "Purchase order", "Product", "Customer"];

export default async function DashboardPage() {
  const user = await requireUser();
  const role = user.role;
  const visible = SECTIONS.filter((s) => can(role, s.perm));
  const quick = createLinksFor(role)
    .sort((a, b) => QUICK.indexOf(a.label) - QUICK.indexOf(b.label))
    .slice(0, 3);
  const showReorder = can(role, "reorder.view");
  const showLow = can(role, "catalog.view");
  const showAgeing = can(role, "payments.record");
  const showQueue = can(role, "service.view");
  const showRevenue = can(role, "reports.sales");

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-x-4 gap-y-4">
        <div>
          <p className="text-body text-muted">{longDate()}</p>
          <h1 className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[28px] font-semibold leading-9 tracking-[-0.03em] text-ink text-balance">
            {greetingFor()}, {user.name.split(" ")[0]}
            <Badge tone="success" size="sm" dot={false} className="translate-y-px">
              {ROLE_LABELS[role]}
            </Badge>
          </h1>
          <p className="mt-1 text-body text-muted">Here is how the dealership is doing today.</p>
        </div>
        {quick.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {quick.map((q, i) => (
              <ButtonLink key={q.href} href={q.href} variant={i === 0 ? "primary" : "secondary"} size="sm">
                <Plus size={15} strokeWidth={2.25} /> New {q.label.toLowerCase()}
              </ButtonLink>
            ))}
          </div>
        )}
      </div>

      <Suspense
        fallback={
          <div className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-6">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <StatCardSkeleton key={i} />
            ))}
          </div>
        }
      >
        <KpiStrip role={role} />
      </Suspense>

      <div className="mb-10 grid gap-4 lg:grid-cols-3">
        {showRevenue && (
          <Suspense fallback={<CardSkeleton className="lg:col-span-2" height={300} />}>
            <RevenueCard />
          </Suspense>
        )}
        {showReorder && (
          <Suspense fallback={<CardSkeleton height={300} />}>
            <ReorderCard />
          </Suspense>
        )}
        {showLow && (
          <Suspense fallback={<CardSkeleton height={230} />}>
            <LowStockCard />
          </Suspense>
        )}
        {showAgeing && (
          <Suspense fallback={<CardSkeleton height={230} />}>
            <AgeingCard />
          </Suspense>
        )}
        {showQueue && (
          <Suspense fallback={<CardSkeleton height={230} />}>
            <ServiceQueueCard />
          </Suspense>
        )}
      </div>

      {visible.length > 1 && (
        <nav
          aria-label="Dashboard sections"
          className="sticky top-14 z-10 -mx-4 mb-8 flex items-center gap-1.5 overflow-x-auto border-b border-line bg-canvas/90 px-4 py-2.5 backdrop-blur sm:-mx-8 sm:px-8"
        >
          <span className="mr-2 shrink-0 text-small font-medium text-muted">Jump to</span>
          {visible.map((s) => (
            <a
              key={s.id}
              href={`#${s.id}`}
              className="shrink-0 rounded-full border border-line-strong bg-surface px-3.5 py-1 text-[13px] font-medium text-stone-700 shadow-xs transition-[color,background-color,border-color] duration-150 hover:border-brand-300 hover:bg-brand-50 hover:text-brand-800"
            >
              {s.label}
            </a>
          ))}
        </nav>
      )}
      {can(role, "reports.sales") && (
        <Suspense fallback={<SectionSkeleton title="Sales" />}>
          <SalesSection />
        </Suspense>
      )}
      {can(role, "reports.stock") && (
        <Suspense fallback={<SectionSkeleton title="Inventory" />}>
          <InventorySection role={role} />
        </Suspense>
      )}
      {can(role, "service.view") && (
        <Suspense fallback={<SectionSkeleton title="Service" />}>
          <ServiceSection role={role} />
        </Suspense>
      )}
      {can(role, "forecast.view") && (
        <Suspense fallback={<SectionSkeleton title="Demand forecast" />}>
          <ForecastSection role={role} />
        </Suspense>
      )}
      {can(role, "reports.financial") && (
        <Suspense fallback={<SectionSkeleton title="Financial summary" />}>
          <FinancialSection />
        </Suspense>
      )}
      {visible.length === 0 && <p className="text-body text-muted">Use the menu to open the modules available to your role.</p>}
    </>
  );
}
