import Link from "next/link";
import { notFound } from "next/navigation";
import { DefList, EmptyState, EnquiryStatusBadge, FarmerTypeBadge, first } from "@/components/crm/Display";
import {
  Badge, ButtonLink, Card, CardBody, CardHeader, PageHeader, StatCard, Table, TBody, TD, TH, THead, TR,
} from "@/components/ui";
import type { Tone } from "@/components/ui";
import { requirePerm } from "@/lib/auth";
import {
  customerCode, getCustomerById, getCustomerPurchases, getCustomerServiceJobs, getCustomerSummary, listEnquiries, sourceLabel,
} from "@/lib/crm";
import { getDb } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { can } from "@/lib/permissions";
import { cn } from "@/lib/cn";

export const metadata = { title: "Customer" };

const INVOICE_TONE: Record<string, Tone> = { paid: "green", partial: "amber", unpaid: "red", cancelled: "gray" };
const TABS = [
  ["purchases", "Purchase history"],
  ["enquiries", "Enquiries"],
  ["service", "Service jobs"],
] as const;

export default async function CustomerPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requirePerm("customers.view");
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const db = getDb();
  const customer = getCustomerById(db, id);
  if (!customer) notFound();

  const tabParam = first((await searchParams).tab);
  const canSeeInvoices = can(user.role, "sales.view");
  const tabs = TABS.filter(([k]) => k !== "purchases" || canSeeInvoices);
  const tab = tabs.some(([k]) => k === tabParam) ? tabParam : tabs[0][0];
  const summary = getCustomerSummary(db, id);
  const canEdit = can(user.role, "customers.edit");
  const canEnquire = can(user.role, "enquiries.manage");
  const canSeeJobs = can(user.role, "service.view");

  return (
    <>
      <PageHeader
        title={customer.name}
        description={`${customerCode(customer.id)} - customer since ${formatDate(customer.created_at)}`}
        actions={
          <>
            <ButtonLink href="/customers" variant="ghost">Back to list</ButtonLink>
            {canEnquire && <ButtonLink href={`/enquiries/new?customer=${customer.id}`} variant="secondary">New enquiry</ButtonLink>}
            {canEdit && <ButtonLink href={`/customers/${customer.id}/edit`}>Edit</ButtonLink>}
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {canSeeInvoices && (
          <>
            <StatCard label="Outstanding" value={<span className={summary.outstanding > 0 ? "text-red-700" : undefined}>{formatINR(summary.outstanding)}</span>} hint="Unpaid on non-cancelled invoices" />
            <StatCard label="Total billed" value={formatINR(summary.billed)} hint={`${summary.invoiceCount} invoice${summary.invoiceCount === 1 ? "" : "s"}`} />
          </>
        )}
        <StatCard label="Open enquiries" value={summary.openEnquiries} />
        <StatCard label="Service jobs" value={summary.serviceJobs} />
      </div>

      <Card className="mb-6">
        <CardHeader title="Profile" />
        <CardBody>
          <DefList
            items={[
              ["Phone", customer.phone],
              ["Email", customer.email],
              ["Farmer / business type", customer.farmer_type ? <FarmerTypeBadge key="t" type={customer.farmer_type} /> : null],
              ["Village", customer.village],
              ["District", customer.district],
              ["State", customer.state],
              ["Land holding", customer.land_acres !== null ? `${customer.land_acres} acres` : null],
              ["Crops", customer.crops],
              ["Preferred machinery", customer.preferred_machinery],
              ["GSTIN", customer.gstin],
            ]}
          />
        </CardBody>
      </Card>

      <div className="mb-4 flex gap-1 overflow-x-auto border-b border-stone-200" role="tablist">
        {tabs.map(([key, label]) => (
          <Link
            key={key}
            href={`/customers/${id}?tab=${key}`}
            role="tab"
            aria-selected={tab === key}
            className={cn(
              "whitespace-nowrap border-b-2 px-4 py-2 text-sm font-medium",
              tab === key ? "border-brand-600 text-brand-700" : "border-transparent text-stone-500 hover:text-stone-800",
            )}
          >
            {label}
          </Link>
        ))}
      </div>

      {tab === "purchases" && canSeeInvoices && <Purchases customerId={id} canLink={canSeeInvoices} />}
      {tab === "enquiries" && <Enquiries customerId={id} canLink={canEnquire} />}
      {tab === "service" && <ServiceJobs customerId={id} canLink={canSeeJobs} />}
    </>
  );
}

function Purchases({ customerId, canLink }: { customerId: number; canLink: boolean }) {
  const invoices = getCustomerPurchases(getDb(), customerId);
  if (invoices.length === 0) {
    return (
      <Card>
        <EmptyState title="No purchases yet" hint="Invoices raised for this customer will appear here." />
      </Card>
    );
  }
  return (
    <div className="space-y-4">
      {invoices.map((inv) => (
        <Card key={inv.id}>
          <CardHeader
            title={
              <span className="flex flex-wrap items-center gap-2">
                {canLink ? (
                  <Link href={`/sales/invoices/${inv.id}`} className="text-brand-700 hover:underline">{inv.no}</Link>
                ) : (
                  inv.no
                )}
                <Badge tone={INVOICE_TONE[inv.status] ?? "gray"}>{inv.status}</Badge>
                <span className="text-xs font-normal text-stone-500">{formatDate(inv.date)}</span>
              </span>
            }
            actions={
              <span className="text-sm text-stone-600">
                {formatINR(inv.total)}
                {inv.status !== "cancelled" && inv.total - inv.paid > 0 && (
                  <span className="ml-2 font-medium text-red-700">due {formatINR(inv.total - inv.paid)}</span>
                )}
              </span>
            }
          />
          <Table>
            <THead>
              <TR>
                <TH>Item</TH>
                <TH className="text-right">Qty</TH>
                <TH className="text-right">Rate</TH>
                <TH className="text-right">Total</TH>
              </TR>
            </THead>
            <TBody>
              {inv.items.map((it) => (
                <TR key={it.id}>
                  <TD>{it.description}</TD>
                  <TD className="text-right">{it.qty}</TD>
                  <TD className="text-right">{formatINR(it.rate)}</TD>
                  <TD className="text-right">{formatINR(it.total)}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      ))}
    </div>
  );
}

function Enquiries({ customerId, canLink }: { customerId: number; canLink: boolean }) {
  const rows = listEnquiries(getDb(), { customerId }, 100, 0);
  return (
    <Card>
      {rows.length === 0 ? (
        <EmptyState title="No enquiries yet" hint="Record an enquiry to start tracking this customer's interest." />
      ) : (
        <Table>
          <THead>
            <TR>
              <TH>Date</TH>
              <TH>Product</TH>
              <TH>Source</TH>
              <TH>Status</TH>
              <TH className="text-right">Budget</TH>
              <TH>Assigned to</TH>
            </TR>
          </THead>
          <TBody>
            {rows.map((e) => (
              <TR key={e.id}>
                <TD>
                  {canLink ? (
                    <Link href={`/enquiries/${e.id}`} className="text-brand-700 hover:underline">{formatDate(e.created_at)}</Link>
                  ) : (
                    formatDate(e.created_at)
                  )}
                </TD>
                <TD>{e.product_name ?? "-"}</TD>
                <TD>{sourceLabel(e.source)}</TD>
                <TD><EnquiryStatusBadge status={e.status} /></TD>
                <TD className="text-right">{e.budget !== null ? formatINR(e.budget) : "-"}</TD>
                <TD>{e.assigned_name ?? "-"}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
    </Card>
  );
}

function ServiceJobs({ customerId, canLink }: { customerId: number; canLink: boolean }) {
  const jobs = getCustomerServiceJobs(getDb(), customerId);
  return (
    <Card>
      {jobs.length === 0 ? (
        <EmptyState title="No service jobs" hint="Job cards opened for this customer will appear here." />
      ) : (
        <Table>
          <THead>
            <TR>
              <TH>Job no.</TH>
              <TH>Opened</TH>
              <TH>Machine</TH>
              <TH>Complaint</TH>
              <TH>Type</TH>
              <TH>Status</TH>
              <TH className="text-right">Total</TH>
            </TR>
          </THead>
          <TBody>
            {jobs.map((j) => (
              <TR key={j.id}>
                <TD>
                  {canLink ? (
                    <Link href={`/service/jobs/${j.id}`} className="text-brand-700 hover:underline">{j.job_no}</Link>
                  ) : (
                    j.job_no
                  )}
                </TD>
                <TD>{formatDate(j.opened_at)}</TD>
                <TD>{j.machine ?? "-"}</TD>
                <TD className="max-w-xs truncate">{j.complaint}</TD>
                <TD>{j.type.replace("_", " ")}</TD>
                <TD><Badge>{j.status.replace("_", " ")}</Badge></TD>
                <TD className="text-right">{formatINR(j.total)}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
    </Card>
  );
}
