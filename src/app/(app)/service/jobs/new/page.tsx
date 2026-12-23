import Link from "next/link";
import { ChevronRight, Users } from "lucide-react";
import { NewJobForm, type UnitOption } from "@/components/service/NewJobForm";
import { Avatar, Button, ButtonLink, Card, EmptyState, FilterBar, PageHeader, ResultCount, SearchInput, TableCard } from "@/components/ui";
import { requirePerm } from "@/lib/auth";
import { get, getDb } from "@/lib/db";
import { todayISO } from "@/lib/dates";
import { unitsOfCustomer } from "@/lib/service/jobs";
import { listTechnicians, searchCustomers } from "@/lib/service/queries";

export const metadata = { title: "New job card" };

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function NewJobPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePerm("service.manage");
  const sp = await searchParams;
  const db = getDb();
  const customerId = Number(one(sp.customer)) || null;
  const q = one(sp.q);
  const customer = customerId
    ? get<{ id: number; name: string; phone: string; village: string | null; district: string | null }>(
        db,
        "SELECT id, name, phone, village, district FROM customers WHERE id = ?",
        customerId,
      )
    : undefined;

  if (!customer) {
    const results = searchCustomers(db, q);
    return (
      <>
        <PageHeader
          backHref="/service/jobs"
          backLabel="All job cards"
          title="New job card"
          description="Step 1 of 2: find the customer."
        />
        <TableCard
          toolbar={
            <FilterBar action="/service/jobs/new">
              <SearchInput name="q" defaultValue={q} placeholder="Search customer by name, phone or village" aria-label="Search customer" autoFocus />
              <Button type="submit">Search</Button>
              <ResultCount>{q ? `Matching "${q}"` : "Recent customers"}</ResultCount>
            </FilterBar>
          }
        >
          {results.length === 0 ? (
            <EmptyState
              icon={<Users />}
              title="No customers found"
              description="Add the customer under Customers first, then come back to open a job card."
              action={<ButtonLink href="/customers/new" variant="secondary" size="sm">New customer</ButtonLink>}
            />
          ) : (
            <ul className="divide-y divide-line-soft">
              {results.map((c) => (
                <li key={c.id}>
                  <Link href={`/service/jobs/new?customer=${c.id}`} className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-surface-hover sm:px-5">
                    <span className="flex min-w-0 items-center gap-3">
                      <Avatar name={c.name} />
                      <span className="min-w-0">
                        <span className="block truncate text-body font-medium text-ink">{c.name}</span>
                        <span className="block truncate text-small text-muted">
                          {c.phone}
                          {c.village ? ` - ${c.village}` : ""}
                          {c.district ? `, ${c.district}` : ""}
                        </span>
                      </span>
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 text-small font-medium text-brand-700">
                      Select <ChevronRight size={14} aria-hidden />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </TableCard>
      </>
    );
  }

  const units: UnitOption[] = unitsOfCustomer(db, customer.id).map((u) => ({
    id: u.id,
    chassis_no: u.chassis_no,
    product_name: u.product_name,
    warranty_end: u.warranty_end,
    open_job:
      get<{ job_no: string }>(db, "SELECT job_no FROM service_jobs WHERE machine_unit_id = ? AND status NOT IN ('completed','delivered') LIMIT 1", u.id)
        ?.job_no ?? null,
  }));
  const wanted = Number(one(sp.unit)) || null;
  const defaultUnitId = wanted && units.some((u) => u.id === wanted && !u.open_job) ? wanted : null;
  const technicians = listTechnicians(db);

  return (
    <>
      <PageHeader
        backHref="/service/jobs"
        backLabel="All job cards"
        title="New job card"
        description="Step 2 of 2: machine, problem and technician."
        actions={<ButtonLink href="/service/jobs/new" variant="secondary">Change customer</ButtonLink>}
      />
      <div className="grid items-start gap-5 lg:grid-cols-3">
        <Card title="Customer" className="lg:col-span-1">
          <div className="flex items-start gap-3">
            <Avatar name={customer.name} />
            <div className="min-w-0">
              <p className="font-medium text-ink">{customer.name}</p>
              <p className="text-body text-stone-600">{customer.phone}</p>
              <p className="text-small text-muted">{[customer.village, customer.district].filter(Boolean).join(", ")}</p>
            </div>
          </div>
          <p className="mt-4 border-t border-line-soft pt-3 text-small text-muted">
            {units.length > 0 ? `${units.length} machine(s) bought from us.` : "No machines on record - enter the model manually."}
          </p>
        </Card>
        <div className="lg:col-span-2">
          <NewJobForm customerId={customer.id} units={units} technicians={technicians} today={todayISO()} defaultUnitId={defaultUnitId} />
        </div>
      </div>
    </>
  );
}
