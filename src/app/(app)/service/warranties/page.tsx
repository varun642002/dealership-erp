import Link from "next/link";
import { Badge, ButtonLink, Card, EmptyRow, Input, PageHeader, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { buttonClass } from "@/components/ui/Button";
import { requirePerm } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { getDb } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { listWarranties, warrantyCounts, type WarrantyState } from "@/lib/service/queries";

export const metadata = { title: "Warranty register" };

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

const STATE_TONE = { active: "green", expiring: "amber", expired: "red" } as const;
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
        title="Warranty register"
        description="Machines sold with warranty cover. Warranty claims on job cards check this register."
        actions={
          <ButtonLink href="/service/jobs" variant="secondary">
            Job cards
          </ButtonLink>
        }
      />
      <div className="mb-4 flex flex-wrap gap-2">
        {tabs.map(([key, label, n]) => (
          <Link
            key={key || "all"}
            href={href(key)}
            className={cn(
              "rounded-full border px-3 py-1.5 text-sm font-medium",
              state === key ? "border-brand-600 bg-brand-600 text-white" : "border-stone-300 bg-white text-stone-700 hover:bg-stone-50",
            )}
          >
            {label} <span className="ml-1 text-xs opacity-80">{n}</span>
          </Link>
        ))}
      </div>
      <Card className="mb-4 p-4">
        <form action="/service/warranties" className="flex gap-2">
          {state && <input type="hidden" name="state" value={state} />}
          <Input name="q" defaultValue={q} placeholder="Search chassis no., machine, customer, phone, invoice" aria-label="Search" />
          <button type="submit" className={buttonClass("primary")}>
            Search
          </button>
        </form>
      </Card>
      <Card>
        <Table>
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
            {rows.length === 0 && <EmptyRow cols={6}>No warranties found.</EmptyRow>}
            {rows.map((w) => (
              <TR key={w.id}>
                <TD>
                  <div className="font-medium text-stone-900">{w.product_name}</div>
                  <div className="text-xs text-stone-500">Chassis {w.chassis_no}</div>
                </TD>
                <TD>
                  {w.customer_name ? (
                    <>
                      <div className="text-stone-800">{w.customer_name}</div>
                      <div className="text-xs text-stone-500">{w.customer_phone}</div>
                    </>
                  ) : (
                    <span className="text-stone-400">-</span>
                  )}
                </TD>
                <TD className="text-stone-600">{w.invoice_no ?? "-"}</TD>
                <TD className="whitespace-nowrap text-stone-600">{formatDate(w.start)}</TD>
                <TD className="whitespace-nowrap text-stone-600">{formatDate(w.end)}</TD>
                <TD>
                  <Badge tone={STATE_TONE[w.state]}>{STATE_LABEL[w.state]}</Badge>
                  {w.state !== "expired" && <span className="ml-2 text-xs text-stone-400">{w.days_left} days left</span>}
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>
    </>
  );
}
