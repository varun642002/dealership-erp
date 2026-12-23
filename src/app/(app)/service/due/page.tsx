import Link from "next/link";
import { Badge, ButtonLink, Card, EmptyRow, Input, PageHeader, Table, TBody, TD, TH, THead, TR } from "@/components/ui";
import { buttonClass } from "@/components/ui/Button";
import { requirePerm } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { getDb } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { can } from "@/lib/permissions";
import { SERVICE_INTERVAL_DAYS } from "@/lib/service/constants";
import { listServiceDue } from "@/lib/service/queries";

export const metadata = { title: "Service due" };

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

const SCOPES = [
  ["overdue", "Overdue"],
  ["soon", "Due in 30 days"],
  ["all", "All machines"],
] as const;

export default async function ServiceDuePage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requirePerm("service.view");
  const sp = await searchParams;
  const q = one(sp.q).trim();
  const raw = one(sp.scope);
  const scope = raw === "soon" || raw === "all" ? raw : "overdue";
  const rows = listServiceDue(getDb(), { q, scope });
  const manage = can(user.role, "service.manage");

  const href = (s: string) => `/service/due?${new URLSearchParams({ ...(q ? { q } : {}), scope: s }).toString()}`;

  return (
    <>
      <PageHeader
        title="Service due"
        description={`Machines due for periodic service: ${Math.round(SERVICE_INTERVAL_DAYS / 30)} months after delivery or the last completed service.`}
        actions={
          <ButtonLink href="/service/jobs" variant="secondary">
            Job cards
          </ButtonLink>
        }
      />
      <div className="mb-4 flex flex-wrap gap-2">
        {SCOPES.map(([key, label]) => (
          <Link
            key={key}
            href={href(key)}
            className={cn(
              "rounded-full border px-3 py-1.5 text-sm font-medium",
              scope === key ? "border-brand-600 bg-brand-600 text-white" : "border-stone-300 bg-white text-stone-700 hover:bg-stone-50",
            )}
          >
            {label}
          </Link>
        ))}
      </div>
      <Card className="mb-4 p-4">
        <form action="/service/due" className="flex gap-2">
          <input type="hidden" name="scope" value={scope} />
          <Input name="q" defaultValue={q} placeholder="Search customer, phone, machine, chassis no." aria-label="Search" />
          <button type="submit" className={buttonClass("primary")}>
            Search
          </button>
        </form>
      </Card>
      <Card>
        <Table>
          <THead>
            <TR>
              <TH>Customer</TH>
              <TH>Phone</TH>
              <TH>Machine</TH>
              <TH>Last</TH>
              <TH>Next service due</TH>
              {manage && <TH className="text-right" />}
            </TR>
          </THead>
          <TBody>
            {rows.length === 0 && <EmptyRow cols={manage ? 6 : 5}>No machines are due for service.</EmptyRow>}
            {rows.map((r) => (
              <TR key={r.machine_unit_id}>
                <TD>
                  <div className="font-medium text-stone-900">{r.customer_name}</div>
                  {r.village && <div className="text-xs text-stone-500">{r.village}</div>}
                </TD>
                <TD className="whitespace-nowrap">
                  <a href={`tel:${r.customer_phone}`} className="text-brand-700 hover:underline">
                    {r.customer_phone}
                  </a>
                </TD>
                <TD>
                  <div className="text-stone-800">{r.product_name}</div>
                  <div className="text-xs text-stone-500">Chassis {r.chassis_no}</div>
                </TD>
                <TD className="whitespace-nowrap text-stone-600">
                  {formatDate(r.last_date)}
                  <span className="ml-1 text-xs text-stone-400">({r.last_kind === "service" ? "service" : "delivery"})</span>
                </TD>
                <TD className="whitespace-nowrap">
                  {formatDate(r.due_date)}{" "}
                  {r.days_overdue > 0 ? <Badge tone="red">{r.days_overdue} days overdue</Badge> : <Badge tone="amber">in {-r.days_overdue} days</Badge>}
                </TD>
                {manage && (
                  <TD className="text-right">
                    <Link
                      href={`/service/jobs/new?customer=${r.customer_id}&unit=${r.machine_unit_id}`}
                      className={buttonClass("secondary", "sm")}
                    >
                      Create job card
                    </Link>
                  </TD>
                )}
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>
    </>
  );
}
