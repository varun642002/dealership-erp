import Link from "next/link";
import { NewJobForm, type UnitOption } from "@/components/service/NewJobForm";
import { ButtonLink, Card, CardBody, CardHeader, Input, PageHeader } from "@/components/ui";
import { buttonClass } from "@/components/ui/Button";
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
        <PageHeader title="New job card" description="Step 1: find the customer." actions={<ButtonLink href="/service/jobs" variant="secondary">Back to job cards</ButtonLink>} />
        <Card className="mb-4 p-4">
          <form action="/service/jobs/new" className="flex gap-2">
            <Input name="q" defaultValue={q} placeholder="Search customer by name, phone or village" aria-label="Search customer" autoFocus />
            <button type="submit" className={buttonClass("primary")}>
              Search
            </button>
          </form>
        </Card>
        <Card>
          <CardHeader title={q ? `Customers matching "${q}"` : "Recent customers"} />
          {results.length === 0 ? (
            <CardBody>
              <p className="text-sm text-stone-500">No customers found. Add the customer under Customers first.</p>
            </CardBody>
          ) : (
            <ul className="divide-y divide-stone-100">
              {results.map((c) => (
                <li key={c.id}>
                  <Link href={`/service/jobs/new?customer=${c.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-stone-50">
                    <span>
                      <span className="block text-sm font-medium text-stone-900">{c.name}</span>
                      <span className="block text-xs text-stone-500">
                        {c.phone}
                        {c.village ? ` - ${c.village}` : ""}
                        {c.district ? `, ${c.district}` : ""}
                      </span>
                    </span>
                    <span className="text-xs font-medium text-brand-700">Select</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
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
      <PageHeader title="New job card" description="Step 2: machine, problem and technician." actions={<ButtonLink href="/service/jobs/new" variant="secondary">Change customer</ButtonLink>} />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="h-fit lg:col-span-1">
          <CardHeader title="Customer" />
          <CardBody>
            <p className="font-medium text-stone-900">{customer.name}</p>
            <p className="text-sm text-stone-600">{customer.phone}</p>
            <p className="text-sm text-stone-500">{[customer.village, customer.district].filter(Boolean).join(", ")}</p>
            <p className="mt-3 text-xs text-stone-500">
              {units.length > 0 ? `${units.length} machine(s) bought from us.` : "No machines on record - enter the model manually."}
            </p>
          </CardBody>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="Job details" />
          <CardBody>
            <NewJobForm customerId={customer.id} units={units} technicians={technicians} today={todayISO()} defaultUnitId={defaultUnitId} />
          </CardBody>
        </Card>
      </div>
    </>
  );
}
