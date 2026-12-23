import Link from "next/link";
import { Download, MapPin, Plus } from "lucide-react";
import { FarmerTypeBadge, first, qs, telHref } from "@/components/crm/Display";
import {
  Avatar, Button, ButtonLink, EmptyRow, FilterBar, FilterSelect, PageHeader, Pagination, ResultCount, SearchInput, Table, TableCard,
  TBody, TD, TH, THead, TR,
} from "@/components/ui";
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
  const cols = canSeeMoney ? 6 : 5;

  return (
    <>
      <PageHeader
        title="Customers"
        description="Farmers, contractors and businesses you sell to, with what they owe."
        actions={
          <>
            {canSeeMoney && (
              <ButtonLink href={`/customers/export${qs(base)}`} variant="secondary">
                <Download size={16} /> Export CSV
              </ButtonLink>
            )}
            {canEdit && (
              <ButtonLink href="/customers/new">
                <Plus size={16} /> New customer
              </ButtonLink>
            )}
          </>
        }
      />

      <TableCard
        toolbar={
          <FilterBar>
            <SearchInput name="q" defaultValue={q} placeholder="Search name, phone or village" aria-label="Search customers" />
            <FilterSelect name="type" defaultValue={farmerType} aria-label="Farmer type">
              <option value="">All types</option>
              {FARMER_TYPES.map((t) => (
                <option key={t} value={t}>{FARMER_TYPE_LABELS[t]}</option>
              ))}
            </FilterSelect>
            <FilterSelect name="district" defaultValue={district} aria-label="District">
              <option value="">All districts</option>
              {districts.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </FilterSelect>
            <Button type="submit" variant="secondary">Filter</Button>
            {hasFilter && <ButtonLink href="/customers" variant="ghost">Clear</ButtonLink>}
            <ResultCount>
              {total} customer{total === 1 ? "" : "s"}{hasFilter ? " match" : ""}
            </ResultCount>
          </FilterBar>
        }
        footer={<Pagination basePath="/customers" params={base} page={current} pageSize={PAGE_SIZE} total={total} noun="customers" />}
      >
        <Table stickyHeader>
          <THead>
            <TR>
              <TH>Customer</TH>
              <TH>Phone</TH>
              <TH>Village / district</TH>
              <TH>Type</TH>
              <TH numeric>Land (acres)</TH>
              {canSeeMoney && <TH numeric>Outstanding</TH>}
            </TR>
          </THead>
          <TBody>
            {rows.length === 0 && (
              <EmptyRow
                cols={cols}
                title={hasFilter ? "No customers match these filters" : "No customers yet"}
                action={
                  hasFilter ? (
                    <ButtonLink href="/customers" variant="secondary" size="sm">Clear filters</ButtonLink>
                  ) : canEdit ? (
                    <ButtonLink href="/customers/new" size="sm">New customer</ButtonLink>
                  ) : undefined
                }
              >
                {hasFilter ? "Try a different search or clear the filters." : "Add your first customer to start tracking sales and enquiries."}
              </EmptyRow>
            )}
            {rows.map((c) => {
              const place = [c.village, c.district].filter(Boolean).join(", ");
              return (
                <TR key={c.id}>
                  <TD>
                    <div className="flex items-center gap-3">
                      <Avatar name={c.name} />
                      <div className="min-w-0">
                        <Link href={`/customers/${c.id}`} className="font-medium text-ink hover:text-brand-700 hover:underline">{c.name}</Link>
                        <div className="text-small text-muted tabular-nums">{customerCode(c.id)}</div>
                      </div>
                    </div>
                  </TD>
                  <TD className="whitespace-nowrap">
                    <a href={telHref(c.phone)} className="text-stone-700 hover:text-brand-700 hover:underline">{c.phone}</a>
                  </TD>
                  <TD>
                    {place ? (
                      <span className="inline-flex items-center gap-1.5 text-stone-700">
                        <MapPin size={13} className="shrink-0 text-faint" aria-hidden /> {place}
                      </span>
                    ) : (
                      <span className="text-faint">&mdash;</span>
                    )}
                  </TD>
                  <TD><FarmerTypeBadge type={c.farmer_type} /></TD>
                  <TD numeric>{c.land_acres ?? <span className="text-faint">&mdash;</span>}</TD>
                  {canSeeMoney && (
                    <TD numeric className="whitespace-nowrap">
                      {c.outstanding > 0 ? <span className="font-medium text-danger-ink">{formatINR(c.outstanding)}</span> : <span className="text-faint">&mdash;</span>}
                    </TD>
                  )}
                </TR>
              );
            })}
          </TBody>
        </Table>
      </TableCard>
    </>
  );
}
