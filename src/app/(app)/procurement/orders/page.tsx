import Link from "next/link";
import { Plus } from "lucide-react";
import { PoStatusBadge, SourceBadge } from "@/components/procurement/shared";
import { Button, ButtonLink, Card, EmptyRow, Input, PageHeader, Select, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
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
      <form className="mb-4 flex flex-wrap gap-2" role="search">
        <Input name="q" defaultValue={q ?? ""} placeholder="Search PO number or supplier" aria-label="Search purchase orders" className="max-w-xs" />
        <Select name="status" defaultValue={status ?? ""} aria-label="Status" className="max-w-[11rem]">
          <option value="">All statuses</option>
          {PO_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.charAt(0).toUpperCase() + s.slice(1)}
            </option>
          ))}
        </Select>
        <Button type="submit" variant="secondary">
          Filter
        </Button>
        {filtered && (
          <ButtonLink href="/procurement/orders" variant="ghost">
            Clear
          </ButtonLink>
        )}
      </form>
      <Card>
        <Table>
          <THead>
            <TR>
              <TH>PO no.</TH>
              <TH>Supplier</TH>
              <TH>Date</TH>
              <TH>Expected</TH>
              <TH>Status</TH>
              <TH>Source</TH>
              <TH className="text-right">Items</TH>
              <TH className="text-right">Total</TH>
              <TH className="text-right">Paid</TH>
            </TR>
          </THead>
          <TBody>
            {rows.length === 0 && <EmptyRow cols={9}>{filtered ? "No purchase orders match these filters." : "No purchase orders yet."}</EmptyRow>}
            {rows.map((o) => (
              <TR key={o.id}>
                <TD>
                  <Link href={`/procurement/orders/${o.id}`} className="font-medium text-brand-700 hover:underline">
                    {o.no}
                  </Link>
                </TD>
                <TD>
                  <Link href={`/procurement/suppliers/${o.supplier_id}`} className="hover:underline">
                    {o.supplier_name}
                  </Link>
                </TD>
                <TD>{formatDate(o.date)}</TD>
                <TD>{o.status === "received" || o.status === "cancelled" ? "-" : formatDate(o.expected_date)}</TD>
                <TD>
                  <PoStatusBadge status={o.status} />
                </TD>
                <TD>
                  <SourceBadge source={o.source} />
                </TD>
                <TD className="text-right">{o.item_count}</TD>
                <TD className="text-right">{formatINR(o.total)}</TD>
                <TD className="text-right">{formatINR(o.paid)}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>
    </>
  );
}
