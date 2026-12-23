import Link from "next/link";
import { Plus, ShoppingCart } from "lucide-react";
import { PoStatusBadge, SourceBadge } from "@/components/procurement/shared";
import { Button, ButtonLink, EmptyRow, FilterBar, FilterChip, PageHeader, ResultCount, SearchInput, Table, TableCard, TBody, TD, TH, THead, TR } from "@/components/ui";
import { requirePerm } from "@/lib/auth";
import { formatDate } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { formatINR } from "@/lib/money";
import { PO_STATUSES, listPurchaseOrders } from "@/lib/procurement";

export const metadata = { title: "Purchase orders" };

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  await requirePerm("purchases.manage");
  const { status, q } = await searchParams;
  const rows = listPurchaseOrders(getDb(), { status, q });
  const filtered = Boolean(status || q);
  const chipHref = (s?: string) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (s) sp.set("status", s);
    const qs = sp.toString();
    return qs ? `/procurement/orders?${qs}` : "/procurement/orders";
  };
  const total = rows.reduce((s, r) => s + r.total, 0);
  return (
    <>
      <PageHeader
        title="Purchase orders"
        description="Orders placed with suppliers: draft, ordered, received."
        actions={
          <ButtonLink href="/procurement/orders/new">
            <Plus size={16} /> New purchase order
          </ButtonLink>
        }
      />
      <TableCard
        toolbar={
          <div className="space-y-3">
            <FilterBar>
              {status && <input type="hidden" name="status" value={status} />}
              <SearchInput name="q" defaultValue={q ?? ""} placeholder="Search PO number or supplier" aria-label="Search purchase orders" />
              <Button type="submit" variant="secondary">
                Search
              </Button>
              {filtered && (
                <ButtonLink href="/procurement/orders" variant="ghost">
                  Clear
                </ButtonLink>
              )}
              <ResultCount>
                {rows.length} order{rows.length === 1 ? "" : "s"} | {formatINR(total)}
              </ResultCount>
            </FilterBar>
            <div className="flex gap-2 overflow-x-auto pb-0.5" role="group" aria-label="Filter by status">
              <FilterChip href={chipHref()} active={!status}>
                All
              </FilterChip>
              {PO_STATUSES.map((s) => (
                <FilterChip key={s} href={chipHref(s)} active={status === s}>
                  {s.charAt(0).toUpperCase() + s.slice(1)}
                </FilterChip>
              ))}
            </div>
          </div>
        }
      >
        <Table>
          <THead>
            <TR>
              <TH>PO no.</TH>
              <TH>Supplier</TH>
              <TH>Date</TH>
              <TH>Expected</TH>
              <TH>Status</TH>
              <TH>Source</TH>
              <TH numeric>Items</TH>
              <TH numeric>Total</TH>
              <TH numeric>Paid</TH>
            </TR>
          </THead>
          <TBody>
            {rows.length === 0 && (
              <EmptyRow
                cols={9}
                icon={<ShoppingCart />}
                title={filtered ? "No purchase orders match these filters" : "No purchase orders yet"}
                action={
                  filtered ? (
                    <ButtonLink href="/procurement/orders" variant="secondary" size="sm">
                      Clear filters
                    </ButtonLink>
                  ) : (
                    <ButtonLink href="/procurement/orders/new" size="sm">
                      New purchase order
                    </ButtonLink>
                  )
                }
              >
                {filtered ? "Try another status or a different search." : "Raise an order when you need to restock machinery or spares."}
              </EmptyRow>
            )}
            {rows.map((o) => (
              <TR key={o.id}>
                <TD>
                  <Link href={`/procurement/orders/${o.id}`} className="font-medium text-brand-700 hover:underline">
                    {o.no}
                  </Link>
                </TD>
                <TD>
                  <Link href={`/procurement/suppliers/${o.supplier_id}`} className="hover:text-brand-700 hover:underline">
                    {o.supplier_name}
                  </Link>
                </TD>
                <TD className="whitespace-nowrap">{formatDate(o.date)}</TD>
                <TD className="whitespace-nowrap">{o.status === "received" || o.status === "cancelled" ? "-" : formatDate(o.expected_date)}</TD>
                <TD>
                  <PoStatusBadge status={o.status} />
                </TD>
                <TD>
                  <SourceBadge source={o.source} />
                </TD>
                <TD numeric>{o.item_count}</TD>
                <TD numeric className="font-medium">
                  {formatINR(o.total)}
                </TD>
                <TD numeric>{formatINR(o.paid)}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </TableCard>
    </>
  );
}
