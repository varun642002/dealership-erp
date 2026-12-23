import Link from "next/link";
import { Plus, Truck } from "lucide-react";
import { Avatar, Button, ButtonLink, EmptyRow, FilterBar, PageHeader, ResultCount, SearchInput, Table, TableCard, TBody, TD, TH, THead, TR } from "@/components/ui";
import { requirePerm } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { formatINR } from "@/lib/money";
import { listSuppliers } from "@/lib/procurement";

export const metadata = { title: "Suppliers" };

export default async function SuppliersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requirePerm("suppliers.manage");
  const { q } = await searchParams;
  const rows = listSuppliers(getDb(), q);
  const payable = rows.reduce((s, r) => s + r.outstanding, 0);
  return (
    <>
      <PageHeader
        title="Suppliers"
        description="Manufacturers and distributors you buy machinery and spares from."
        actions={
          <ButtonLink href="/procurement/suppliers/new">
            <Plus size={16} /> Add supplier
          </ButtonLink>
        }
      />
      <TableCard
        toolbar={
          <FilterBar>
            <SearchInput name="q" defaultValue={q ?? ""} placeholder="Search name, phone, GSTIN or state" aria-label="Search suppliers" />
            <Button type="submit" variant="secondary">
              Search
            </Button>
            {q && (
              <ButtonLink href="/procurement/suppliers" variant="ghost">
                Clear
              </ButtonLink>
            )}
            <ResultCount>
              {rows.length} supplier{rows.length === 1 ? "" : "s"}
              {payable > 0 && <> | {formatINR(payable)} payable</>}
            </ResultCount>
          </FilterBar>
        }
      >
        <Table>
          <THead>
            <TR>
              <TH>Supplier</TH>
              <TH>GSTIN</TH>
              <TH>Phone</TH>
              <TH>State</TH>
              <TH numeric>Products</TH>
              <TH numeric>Orders</TH>
              <TH numeric>Payable</TH>
            </TR>
          </THead>
          <TBody>
            {rows.length === 0 && (
              <EmptyRow
                cols={7}
                icon={<Truck />}
                title={q ? "No suppliers match your search" : "No suppliers yet"}
                action={
                  q ? (
                    <ButtonLink href="/procurement/suppliers" variant="secondary" size="sm">
                      Clear search
                    </ButtonLink>
                  ) : (
                    <ButtonLink href="/procurement/suppliers/new" size="sm">
                      Add supplier
                    </ButtonLink>
                  )
                }
              >
                {q ? "Check the spelling, or search by phone number or GSTIN instead." : "Add the companies you buy from so purchase orders and payables can be tracked."}
              </EmptyRow>
            )}
            {rows.map((s) => (
              <TR key={s.id}>
                <TD>
                  <Link href={`/procurement/suppliers/${s.id}`} className="group flex items-center gap-3">
                    <Avatar name={s.name} size="sm" />
                    <span className="font-medium text-ink group-hover:text-brand-700 group-hover:underline">{s.name}</span>
                  </Link>
                </TD>
                <TD className="font-mono text-small text-muted">{s.gstin ?? "-"}</TD>
                <TD className="whitespace-nowrap">{s.phone ?? "-"}</TD>
                <TD>{s.state ?? "-"}</TD>
                <TD numeric>{s.product_count}</TD>
                <TD numeric>{s.order_count}</TD>
                <TD numeric className={s.outstanding > 0 ? "font-medium text-danger-ink" : "text-muted"}>
                  {formatINR(s.outstanding)}
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </TableCard>
    </>
  );
}
