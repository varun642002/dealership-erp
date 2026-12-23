import Link from "next/link";
import { Button, ButtonLink, Card, Input, PageHeader, Select, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { EmptyState, FarmerTypeBadge, first, qs } from "@/components/crm/Display";
import { requirePerm } from "@/lib/auth";
import { countCustomers, customerCode, FARMER_TYPES, FARMER_TYPE_LABELS, listCustomers, listDistricts } from "@/lib/crm";
import { getDb } from "@/lib/db";
import { formatINR } from "@/lib/money";
import { can } from "@/lib/permissions";

export const metadata = { title: "Customers" };

const PAGE_SIZE = 25;

export default async function CustomersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePerm("customers.view");
  const sp = await searchParams;
  const q = first(sp.q).trim();
  const type = first(sp.type);
  const district = first(sp.district);
  const page = Math.max(1, Number.parseInt(first(sp.page), 10) || 1);
  const farmerType = (FARMER_TYPES as readonly string[]).includes(type) ? type : "";

  const db = getDb();
  const filter = { q, farmerType, district };
  const total = countCustomers(db, filter);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const current = Math.min(page, pages);
  const rows = listCustomers(db, filter, PAGE_SIZE, (current - 1) * PAGE_SIZE);
  const districts = listDistricts(db);
  const canEdit = can(user.role, "customers.edit");
  const canSeeMoney = can(user.role, "sales.view");
  const hasFilter = Boolean(q || farmerType || district);
  const base = { q, type: farmerType, district };

  return (
    <>
      <PageHeader
        title="Customers"
        description={`${total} customer${total === 1 ? "" : "s"}${hasFilter ? " match your filters" : ""}.`}
        actions={
          <>
            {canSeeMoney && <ButtonLink href={`/customers/export${qs(base)}`} variant="secondary">Export CSV</ButtonLink>}
            {canEdit && <ButtonLink href="/customers/new">New customer</ButtonLink>}
          </>
        }
      />

      <form method="get" className="mb-4 grid gap-3 sm:grid-cols-[1fr_12rem_12rem_auto]">
        <Input name="q" defaultValue={q} placeholder="Search name, phone or village" aria-label="Search customers" />
        <Select name="type" defaultValue={farmerType} aria-label="Farmer type">
          <option value="">All types</option>
          {FARMER_TYPES.map((t) => (
            <option key={t} value={t}>{FARMER_TYPE_LABELS[t]}</option>
          ))}
        </Select>
        <Select name="district" defaultValue={district} aria-label="District">
          <option value="">All districts</option>
          {districts.map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </Select>
        <div className="flex gap-2">
          <Button type="submit">Filter</Button>
          {hasFilter && <ButtonLink href="/customers" variant="ghost">Clear</ButtonLink>}
        </div>
      </form>

      <Card>
        {rows.length === 0 ? (
          <EmptyState
            title={hasFilter ? "No customers match these filters" : "No customers yet"}
            hint={hasFilter ? "Try a different search or clear the filters." : "Add your first customer to start tracking sales and enquiries."}
            action={!hasFilter && canEdit ? <ButtonLink href="/customers/new">New customer</ButtonLink> : undefined}
          />
        ) : (
          <Table>
            <THead>
              <TR>
                <TH>ID</TH>
                <TH>Name</TH>
                <TH>Phone</TH>
                <TH>Village / district</TH>
                <TH>Type</TH>
                <TH className="text-right">Land (acres)</TH>
                {canSeeMoney && <TH className="text-right">Outstanding</TH>}
              </TR>
            </THead>
            <TBody>
              {rows.map((c) => (
                <TR key={c.id}>
                  <TD className="text-stone-500">{customerCode(c.id)}</TD>
                  <TD>
                    <Link href={`/customers/${c.id}`} className="font-medium text-brand-700 hover:underline">{c.name}</Link>
                  </TD>
                  <TD>{c.phone}</TD>
                  <TD>{[c.village, c.district].filter(Boolean).join(", ") || "-"}</TD>
                  <TD><FarmerTypeBadge type={c.farmer_type} /></TD>
                  <TD className="text-right">{c.land_acres ?? "-"}</TD>
                  {canSeeMoney && (
                    <TD className={`text-right ${c.outstanding > 0 ? "font-medium text-red-700" : "text-stone-500"}`}>
                      {c.outstanding > 0 ? formatINR(c.outstanding) : "-"}
                    </TD>
                  )}
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>

      {pages > 1 && (
        <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Pagination">
          <span className="text-stone-500">Page {current} of {pages}</span>
          <div className="flex gap-2">
            {current > 1 && <ButtonLink href={`/customers${qs({ ...base, page: current - 1 })}`} variant="secondary" size="sm">Previous</ButtonLink>}
            {current < pages && <ButtonLink href={`/customers${qs({ ...base, page: current + 1 })}`} variant="secondary" size="sm">Next</ButtonLink>}
          </div>
        </nav>
      )}
    </>
  );
}
