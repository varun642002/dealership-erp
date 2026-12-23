import Link from "next/link";
import { ClipboardCheck } from "lucide-react";
import {
  Button,
  EmptyRow,
  FilterBar,
  FilterChip,
  PageHeader,
  Pagination,
  ResultCount,
  SearchInput,
  Table,
  TableCard,
  TBody,
  TD,
  TH,
  THead,
  TR,
  buttonClass,
} from "@/components/ui";
import { OrderBadge } from "@/components/sales/badges";
import { requirePerm } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { listOrders } from "@/lib/sales";
import { int, str, type SP } from "@/lib/sales/params";

export const metadata = { title: "Sales orders" };

const STATUSES = ["draft", "confirmed", "invoiced", "cancelled"];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default async function OrdersPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePerm("sales.view");
  const sp = await searchParams;
  const q = str(sp.q);
  const status = str(sp.status);
  const res = listOrders(getDb(), { q, status: STATUSES.includes(status) ? status : undefined, page: int(sp.page) });
  const chipHref = (s: string) => {
    const qs = new URLSearchParams(Object.entries({ q, status: s }).filter(([, v]) => v)).toString();
    return qs ? `/sales/orders?${qs}` : "/sales/orders";
  };
  return (
    <>
      <PageHeader title="Sales orders" description="Confirmed orders reserve the selected machines until they are invoiced. Create orders by converting a quotation." />
      <TableCard
        toolbar={
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <FilterChip href={chipHref("")} active={!status}>All</FilterChip>
              {STATUSES.map((s) => (
                <FilterChip key={s} href={chipHref(s)} active={status === s}>
                  {cap(s)}
                </FilterChip>
              ))}
            </div>
            <FilterBar>
              {status && <input type="hidden" name="status" value={status} />}
              <SearchInput name="q" defaultValue={q} placeholder="Order no., customer name or phone" />
              <Button type="submit" variant="secondary">Search</Button>
              {q && <Link href={chipHref(status)} className={buttonClass("ghost")}>Clear search</Link>}
              <ResultCount>{res.total} {res.total === 1 ? "order" : "orders"}</ResultCount>
            </FilterBar>
          </div>
        }
        footer={<Pagination basePath="/sales/orders" params={{ q, status }} page={res.page} pageSize={res.pageSize} total={res.total} noun="orders" />}
      >
        <Table>
          <THead>
            <tr>
              <TH>Order</TH>
              <TH>Customer</TH>
              <TH>Quotation</TH>
              <TH>Date</TH>
              <TH>Status</TH>
              <TH numeric>Total</TH>
            </tr>
          </THead>
          <TBody>
            {res.rows.length === 0 && (
              <EmptyRow
                cols={6}
                icon={<ClipboardCheck />}
                title={q || status ? "No orders match these filters" : "No sales orders yet"}
                action={
                  q || status ? (
                    <Link href="/sales/orders" className={buttonClass("secondary", "sm")}>Clear filters</Link>
                  ) : (
                    <Link href="/sales/quotations" className={buttonClass("secondary", "sm")}>Go to quotations</Link>
                  )
                }
              >
                {q || status ? "Try a different search or status." : "Convert an accepted quotation to start one."}
              </EmptyRow>
            )}
            {res.rows.map((r) => (
              <TR key={r.id}>
                <TD><Link href={`/sales/orders/${r.id}`} className="font-medium text-brand-700 hover:underline">{r.no}</Link></TD>
                <TD>
                  <p>{r.customer_name}</p>
                  <p className="text-label text-muted">{r.customer_phone}</p>
                </TD>
                <TD>
                  {r.quotation_id ? <Link href={`/sales/quotations/${r.quotation_id}`} className="text-stone-600 hover:underline">{r.quotation_no}</Link> : "-"}
                </TD>
                <TD className="whitespace-nowrap">{formatDate(r.date)}</TD>
                <TD><OrderBadge status={r.status} /></TD>
                <TD numeric className="font-medium">{formatINR(r.total)}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </TableCard>
    </>
  );
}
