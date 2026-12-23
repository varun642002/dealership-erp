import Link from "next/link";
import { Plus } from "lucide-react";
import { ButtonLink, Card, EmptyRow, Input, PageHeader, Table, TBody, TD, TH, THead, TR, Button } from "@/components/ui";
import { requirePerm } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { formatINR } from "@/lib/money";
import { listSuppliers } from "@/lib/procurement";

export const metadata = { title: "Suppliers" };

export default async function SuppliersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requirePerm("suppliers.manage");
  const { q } = await searchParams;
  const rows = listSuppliers(getDb(), q);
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
      <form className="mb-4 flex flex-wrap gap-2" role="search">
        <Input name="q" defaultValue={q ?? ""} placeholder="Search name, phone, GSTIN or state" aria-label="Search suppliers" className="max-w-sm" />
        <Button type="submit" variant="secondary">
          Search
        </Button>
        {q && (
          <ButtonLink href="/procurement/suppliers" variant="ghost">
            Clear
          </ButtonLink>
        )}
      </form>
      <Card>
        <Table>
          <THead>
            <TR>
              <TH>Supplier</TH>
              <TH>GSTIN</TH>
              <TH>Phone</TH>
              <TH>State</TH>
              <TH className="text-right">Products</TH>
              <TH className="text-right">Orders</TH>
              <TH className="text-right">Payable</TH>
            </TR>
          </THead>
          <TBody>
            {rows.length === 0 && <EmptyRow cols={7}>{q ? "No suppliers match your search." : "No suppliers yet. Add your first supplier."}</EmptyRow>}
            {rows.map((s) => (
              <TR key={s.id}>
                <TD>
                  <Link href={`/procurement/suppliers/${s.id}`} className="font-medium text-brand-700 hover:underline">
                    {s.name}
                  </Link>
                </TD>
                <TD className="font-mono text-xs">{s.gstin ?? "-"}</TD>
                <TD>{s.phone ?? "-"}</TD>
                <TD>{s.state ?? "-"}</TD>
                <TD className="text-right">{s.product_count}</TD>
                <TD className="text-right">{s.order_count}</TD>
                <TD className={`text-right font-medium ${s.outstanding > 0 ? "text-red-700" : "text-stone-500"}`}>{formatINR(s.outstanding)}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>
    </>
  );
}
