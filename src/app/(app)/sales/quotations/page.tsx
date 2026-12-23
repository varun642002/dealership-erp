import Link from "next/link";
import { FileText, Plus } from "lucide-react";
import {
  Button,
  ButtonLink,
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
import { QuotationBadge } from "@/components/sales/badges";
import { requirePerm } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { can } from "@/lib/permissions";
import { listQuotations } from "@/lib/sales";
import { int, str, type SP } from "@/lib/sales/params";

export const metadata = { title: "Quotations" };

const STATUSES = ["draft", "sent", "accepted", "rejected", "converted"];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default async function QuotationsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requirePerm("sales.view");
  const sp = await searchParams;
  const q = str(sp.q);
  const status = str(sp.status);
  const res = listQuotations(getDb(), { q, status: STATUSES.includes(status) ? status : undefined, page: int(sp.page) });
  const canCreate = can(user.role, "sales.create");
  const chipHref = (s: string) => {
    const qs = new URLSearchParams(Object.entries({ q, status: s }).filter(([, v]) => v)).toString();
    return qs ? `/sales/quotations?${qs}` : "/sales/quotations";
  };

  return (
    <>
      <PageHeader
        title="Quotations"
        description="Price offers sent to customers. Accepted quotations convert into sales orders."
        actions={
          canCreate && (
            <ButtonLink href="/sales/quotations/new">
              <Plus size={16} /> New quotation
            </ButtonLink>
          )
        }
      />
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
              <SearchInput name="q" defaultValue={q} placeholder="Quotation no., customer name or phone" />
              <Button type="submit" variant="secondary">Search</Button>
              {q && <Link href={chipHref(status)} className={buttonClass("ghost")}>Clear search</Link>}
              <ResultCount>{res.total} {res.total === 1 ? "quotation" : "quotations"}</ResultCount>
            </FilterBar>
          </div>
        }
        footer={<Pagination basePath="/sales/quotations" params={{ q, status }} page={res.page} pageSize={res.pageSize} total={res.total} noun="quotations" />}
      >
        <Table>
          <THead>
            <tr>
              <TH>Quotation</TH>
              <TH>Customer</TH>
              <TH>Date</TH>
              <TH>Valid until</TH>
              <TH>Status</TH>
              <TH numeric>Total</TH>
            </tr>
          </THead>
          <TBody>
            {res.rows.length === 0 && (
              <EmptyRow
                cols={6}
                icon={<FileText />}
                title={q || status ? "No quotations match these filters" : "No quotations yet"}
                action={
                  q || status ? (
                    <Link href="/sales/quotations" className={buttonClass("secondary", "sm")}>Clear filters</Link>
                  ) : canCreate ? (
                    <ButtonLink href="/sales/quotations/new" size="sm"><Plus size={14} /> New quotation</ButtonLink>
                  ) : undefined
                }
              >
                {q || status ? "Try a different search or status." : "Create the first one for a customer enquiry."}
              </EmptyRow>
            )}
            {res.rows.map((r) => (
              <TR key={r.id}>
                <TD>
                  <Link href={`/sales/quotations/${r.id}`} className="font-medium text-brand-700 hover:underline">{r.no}</Link>
                </TD>
                <TD>
                  <p>{r.customer_name}</p>
                  <p className="text-label text-muted">{r.customer_phone}</p>
                </TD>
                <TD className="whitespace-nowrap">{formatDate(r.date)}</TD>
                <TD className="whitespace-nowrap">{formatDate(r.valid_until) || "-"}</TD>
                <TD><QuotationBadge status={r.status} validUntil={r.valid_until} /></TD>
                <TD numeric className="font-medium">{formatINR(r.total)}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </TableCard>
    </>
  );
}
