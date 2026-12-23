import { Suspense } from "react";
import { FinancialSection } from "@/components/dashboard/FinancialSection";
import { ForecastSection } from "@/components/dashboard/ForecastSection";
import { InventorySection } from "@/components/dashboard/InventorySection";
import { KpiStrip } from "@/components/dashboard/KpiStrip";
import { SalesSection } from "@/components/dashboard/SalesSection";
import { SectionSkeleton } from "@/components/dashboard/Section";
import { ServiceSection } from "@/components/dashboard/ServiceSection";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { can, ROLE_LABELS, type Perm } from "@/lib/permissions";

export const metadata = { title: "Dashboard" };

const SECTIONS: { id: string; label: string; perm: Perm }[] = [
  { id: "sales", label: "Sales", perm: "reports.sales" },
  { id: "inventory", label: "Inventory", perm: "reports.stock" },
  { id: "service", label: "Service", perm: "service.view" },
  { id: "forecast", label: "Forecast", perm: "forecast.view" },
  { id: "financial", label: "Financial", perm: "reports.financial" },
];

export default async function DashboardPage() {
  const user = await requireUser();
  const role = user.role;
  const visible = SECTIONS.filter((s) => can(role, s.perm));
  return (
    <>
      <PageHeader title={`Welcome, ${user.name.split(" ")[0]}`} description={`Signed in as ${ROLE_LABELS[role]}`} />
      <Suspense fallback={<div className="mb-6 h-24 animate-pulse rounded-xl bg-stone-100" />}>
        <KpiStrip role={role} />
      </Suspense>
      {visible.length > 1 && (
        <nav aria-label="Dashboard sections" className="sticky top-14 z-10 -mx-4 mb-6 flex gap-2 overflow-x-auto border-b border-stone-200 bg-stone-50/95 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6">
          {visible.map((s) => (
            <a key={s.id} href={`#${s.id}`} className="rounded-full border border-stone-300 bg-white px-3 py-1 text-sm text-stone-700 hover:bg-stone-100">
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
      {visible.length === 0 && <p className="text-sm text-stone-600">Use the menu to open the modules available to your role.</p>}
    </>
  );
}
