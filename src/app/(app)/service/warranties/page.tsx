import { ShieldCheck } from "lucide-react";
import {
  Avatar, Badge, Button, ButtonLink, EmptyRow, FilterBar, FilterChip, PageHeader, ResultCount, SearchInput, Table, TableCard, TBody, TD, TH, THead, TR,
} from "@/components/ui";
import { requirePerm } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { listWarranties, warrantyCounts, type WarrantyState } from "@/lib/service/queries";

export const metadata = { title: "Warranty register" };

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

const STATE_TONE = { active: "success", expiring: "warning", expired: "danger" } as const;
const STATE_LABEL = { active: "Active", expiring: "Expiring in 30 days", expired: "Expired" } as const;

export default async function WarrantiesPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePerm("service.view");
  const sp = await searchParams;
  const q = one(sp.q).trim();
  const raw = one(sp.state);
  const state: WarrantyState | "" = raw === "active" || raw === "expiring" || raw === "expired" ? raw : "";
  const db = getDb();
  const counts = warrantyCounts(db);
  const rows = listWarranties(db, { q, state });

  const href = (s: string) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (s) p.set("state", s);
    const str = p.toString();
    return str ? `/service/warranties?${str}` : "/service/warranties";
  };
  const tabs: [string, string, number][] = [
    ["", "All", counts.all],
    ["active", "Active", counts.active],
    ["expiring", "Expiring soon", counts.expiring],
    ["expired", "Expired", counts.expired],
  ];

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Service", href: "/service/jobs" }, { label: "Warranties" }]}
        title="Warranty register"
        description="Machines sold with warranty cover. Warranty claims on job cards check this register."
        actions={
          <ButtonLink href="/service/jobs" variant="secondary">
            Job cards
          </ButtonLink>
        }
      />
      <nav aria-label="Warranty state" className="mb-4 flex flex-wrap gap-2">
        {tabs.map(([key, label, n]) => (
          <FilterChip key={key || "all"} href={href(key)} active={state === key} count={n}>
            {label}
          </FilterChip>
        ))}
      </nav>
      <TableCard
        toolbar={
          <FilterBar action="/service/warranties">
            {state && <input type="hidden" name="state" value={state} />}
            <SearchInput name="q" defaultValue={q} placeholder="Search chassis no., machine, customer, phone, invoice" aria-label="Search" />
            <Button type="submit" variant="secondary">
              Search
            </Button>
            {q && (
              <ButtonLink href={href(state)} variant="ghost">
                Clear
              </ButtonLink>
            )}
            <ResultCount>
              {rows.length} warrant{rows.length === 1 ? "y" : "ies"}
            </ResultCount>
          </FilterBar>
        }
      >
        <Table stickyHeader>
          <THead>
            <TR>
              <TH>Machine</TH>
              <TH>Customer</TH>
              <TH>Invoice</TH>
              <TH>Start</TH>
              <TH>End</TH>
              <TH>Status</TH>
            </TR>
          </THead>
          <TBody>
            {rows.length === 0 && (
              <EmptyRow cols={6} icon={<ShieldCheck />} title="No warranties found">
                {q || state ? "Try a different search or clear the filter." : "Warranties appear here when a machine is sold with cover."}
              </EmptyRow>
            )}
            {rows.map((w) => (
              <TR key={w.id}>
                <TD>
                  <div className="font-medium text-ink">{w.product_name}</div>
                  <div className="text-small text-muted">Chassis {w.chassis_no}</div>
                </TD>
                <TD>
                  {w.customer_name ? (
                    <div className="flex items-center gap-2.5">
                      <Avatar name={w.customer_name} size="sm" />
                      <div className="min-w-0">
                        <div className="text-ink">{w.customer_name}</div>
                        <div className="text-small text-muted">{w.customer_phone}</div>
                      </div>
                    </div>
                  ) : (
                    <span className="text-faint">&mdash;</span>
                  )}
                </TD>
                <TD className="text-stone-600">{w.invoice_no ?? <span className="text-faint">&mdash;</span>}</TD>
                <TD className="whitespace-nowrap text-stone-600">{formatDate(w.start)}</TD>
                <TD className="whitespace-nowrap text-stone-600">{formatDate(w.end)}</TD>
                <TD className="whitespace-nowrap">
                  <Badge tone={STATE_TONE[w.state]}>{STATE_LABEL[w.state]}</Badge>
                  {w.state !== "expired" && <span className="ml-2 text-small text-muted tabular-nums">{w.days_left} days left</span>}
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </TableCard>
    </>
  );
}
