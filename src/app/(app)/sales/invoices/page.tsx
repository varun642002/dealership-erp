import Link from "next/link";
import { Download, Plus, Receipt, X } from "lucide-react";
import {
  Button,
  ButtonLink,
  EmptyRow,
  FilterBar,
  FilterChip,
  FilterSelect,
  Pagination,
  ResultCount,
  SearchInput,
  StatCard,
  StatusBadge,
  Table,
  TableCard,
  TBody,
  TD,
  TH,
  THead,
  TR,
  PageHeader,
  buttonClass,
} from "@/components/ui";
import { DateFilter, PaidBar } from "@/components/sales/RecordParts";
import { requirePerm } from "@/lib/auth";
import { get, getDb } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { can } from "@/lib/permissions";
import { listInvoices } from "@/lib/sales";
import { int, isoDate, str, type SP } from "@/lib/sales/params";

export const metadata = { title: "Invoices" };

const STATUSES = ["unpaid", "partial", "paid", "cancelled"];
const DELIVERY = ["pending", "scheduled", "delivered"];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requirePerm("sales.view");
  const sp = await searchParams;
  const db = getDb();
  const q = str(sp.q);
  const status = STATUSES.includes(str(sp.status)) ? str(sp.status) : "";
  const delivery = DELIVERY.includes(str(sp.delivery)) ? str(sp.delivery) : "";
  const customerId = int(sp.customer);
  const from = isoDate(sp.from) ?? "";
  const to = isoDate(sp.to) ?? "";
  const res = listInvoices(db, { q, status, delivery, customerId, from, to, page: int(sp.page) });
  const customer = customerId ? get<{ name: string }>(db, "SELECT name FROM customers WHERE id = ?", customerId) : undefined;
  const filters = { q, status, delivery, customer: customerId ? String(customerId) : "", from, to };
  const exportQs = new URLSearchParams(Object.entries(filters).filter(([, v]) => v)).toString();
  const filtered = Boolean(q || status || delivery || customerId || from || to);
  const chipHref = (s: string) => {
    const qs = new URLSearchParams(Object.entries({ ...filters, status: s }).filter(([, v]) => v)).toString();
    return qs ? `/sales/invoices?${qs}` : "/sales/invoices";
  };
  const canCreate = can(user.role, "sales.create");

  return (
    <>
      <PageHeader
        title="Invoices"
        description="GST tax invoices for machinery and spare parts."
        actions={
          <>
            <a href={`/sales/invoices/export${exportQs ? "?" + exportQs : ""}`} className={buttonClass("secondary")}>
              <Download size={16} /> Export CSV
            </a>
            {canCreate && (
              <ButtonLink href="/sales/invoices/new">
                <Plus size={16} /> New invoice
              </ButtonLink>
            )}
          </>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <StatCard label="Invoices" value={res.total} hint={filtered ? "matching filters" : "all time"} />
        <StatCard label="Billed" value={formatINR(res.sumTotal)} hint="excluding cancelled" />
        <StatCard label="Outstanding" value={formatINR(res.sumTotal - res.sumPaid)} hint={`${formatINR(res.sumPaid)} collected`} />
      </div>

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
              {customer && (
                <Link
                  href={`/sales/invoices?${new URLSearchParams(Object.entries({ ...filters, customer: "" }).filter(([, v]) => v)).toString()}`}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full bg-brand-50 px-3 text-[13px] font-medium text-brand-800 hover:bg-brand-100"
                >
                  Customer: {customer.name} <X size={13} aria-hidden />
                  <span className="sr-only">Remove customer filter</span>
                </Link>
              )}
            </div>
            <FilterBar>
              {customerId && <input type="hidden" name="customer" value={customerId} />}
              {status && <input type="hidden" name="status" value={status} />}
              <SearchInput name="q" defaultValue={q} placeholder="Invoice no., customer name or phone" />
              <FilterSelect name="delivery" defaultValue={delivery} aria-label="Delivery status">
                <option value="">All deliveries</option>
                {DELIVERY.map((s) => (
                  <option key={s} value={s}>{cap(s)}</option>
                ))}
              </FilterSelect>
              <DateFilter name="from" label="From" defaultValue={from} />
              <DateFilter name="to" label="To" defaultValue={to} />
              <Button type="submit" variant="secondary">Apply</Button>
              {filtered && <Link href="/sales/invoices" className={buttonClass("ghost")}>Clear</Link>}
              <ResultCount>{res.total} {res.total === 1 ? "invoice" : "invoices"}</ResultCount>
            </FilterBar>
          </div>
        }
        footer={<Pagination basePath="/sales/invoices" params={filters} page={res.page} pageSize={res.pageSize} total={res.total} noun="invoices" />}
      >
        <Table>
          <THead>
            <tr>
              <TH>Invoice</TH>
              <TH>Customer</TH>
              <TH>Date</TH>
              <TH>Payment</TH>
              <TH>Delivery</TH>
              <TH numeric>Total</TH>
              <TH numeric>Collected</TH>
              <TH numeric>Balance</TH>
            </tr>
          </THead>
          <TBody>
            {res.rows.length === 0 && (
              <EmptyRow
                cols={8}
                icon={<Receipt />}
                title={filtered ? "No invoices match these filters" : "No invoices yet"}
                action={
                  filtered ? (
                    <Link href="/sales/invoices" className={buttonClass("secondary", "sm")}>Clear filters</Link>
                  ) : canCreate ? (
                    <ButtonLink href="/sales/invoices/new" size="sm"><Plus size={14} /> Create an invoice</ButtonLink>
                  ) : undefined
                }
              >
                {filtered ? "Try a wider date range or remove a filter." : "Invoices appear here once a sale is billed."}
              </EmptyRow>
            )}
            {res.rows.map((r) => (
              <TR key={r.id}>
                <TD>
                  <Link href={`/sales/invoices/${r.id}`} className="font-medium text-brand-700 hover:underline">{r.no}</Link>
                  <p className="text-label capitalize text-muted">{r.sale_type} sale</p>
                </TD>
                <TD>
                  <Link href={`/sales/invoices?customer=${r.customer_id}`} className="hover:underline">{r.customer_name}</Link>
                  <p className="text-label text-muted">{r.customer_phone}</p>
                </TD>
                <TD className="whitespace-nowrap">{formatDate(r.date)}</TD>
                <TD><StatusBadge status={r.status} /></TD>
                <TD><StatusBadge status={r.delivery_status} /></TD>
                <TD numeric className="font-medium">{formatINR(r.total)}</TD>
                <TD numeric><PaidBar paid={r.paid} total={r.total} status={r.status} /></TD>
                <TD numeric>{r.status === "cancelled" ? "-" : formatINR(r.total - r.paid)}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </TableCard>
    </>
  );
}
