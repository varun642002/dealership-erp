import Link from "next/link";
import { notFound } from "next/navigation";
import { Briefcase, Mail, MapPin, Phone, Plus, Pencil, Receipt, Sprout, Tractor, Wallet, Wrench } from "lucide-react";
import { DefList, EmptyState, EnquiryStatusBadge, FarmerTypeBadge, first, telHref } from "@/components/crm/Display";
import {
  Avatar, Badge, ButtonLink, buttonClass, Card, EmptyRow, PageHeader, StatCard, StatusBadge, Table, TableCard, TBody, TD, TH, THead, Tabs, TR,
} from "@/components/ui";
import { requirePerm } from "@/lib/auth";
import {
  customerCode, getCustomerById, getCustomerPurchases, getCustomerServiceJobs, getCustomerSummary, listEnquiries, sourceLabel,
  type Customer,
} from "@/lib/crm";
import { getDb } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { can } from "@/lib/permissions";

export const metadata = { title: "Customer" };

const TABS = [
  ["overview", "Overview"],
  ["purchases", "Purchases"],
  ["enquiries", "Enquiries"],
  ["service", "Service"],
] as const;

function tags(customer: Customer): string[] {
  return (customer.crops ?? "").split(/[,;/]+/).map((t) => t.trim()).filter(Boolean).slice(0, 8);
}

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
  const place = [customer.village, customer.district, customer.state].filter(Boolean).join(", ");
  const cropTags = tags(customer);
  const tabHref = (k: string) => `/customers/${id}?tab=${k}`;

  return (
    <>
      <PageHeader
        backHref="/customers"
        backLabel="All customers"
        title={customer.name}
        description={`${customerCode(customer.id)} - customer since ${formatDate(customer.created_at)}`}
        badges={customer.farmer_type ? <FarmerTypeBadge type={customer.farmer_type} /> : undefined}
        actions={
          <>
            {canEnquire && (
              <ButtonLink href={`/enquiries/new?customer=${customer.id}`} variant="secondary">
                <Plus size={16} /> New enquiry
              </ButtonLink>
            )}
            {canEdit && (
              <ButtonLink href={`/customers/${customer.id}/edit`}>
                <Pencil size={16} /> Edit
              </ButtonLink>
            )}
          </>
        }
      />

      <Card padding="md" className="mb-5">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          <Avatar name={customer.name} size="lg" />
          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex flex-wrap gap-2">
              <a href={telHref(customer.phone)} className={buttonClass("secondary", "sm")}>
                <Phone size={14} /> {customer.phone}
              </a>
              {customer.email && (
                <a href={`mailto:${customer.email}`} className={buttonClass("secondary", "sm")}>
                  <Mail size={14} /> {customer.email}
                </a>
              )}
              {place && (
                <span className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-surface-2 px-3 text-[13px] text-stone-700">
                  <MapPin size={14} className="text-faint" aria-hidden /> {place}
                </span>
              )}
            </div>
            {(cropTags.length > 0 || customer.land_acres !== null || customer.preferred_machinery) && (
              <div className="flex flex-wrap items-center gap-1.5">
                {customer.land_acres !== null && <Badge tone="neutral" dot={false}>{customer.land_acres} acres</Badge>}
                {cropTags.map((t) => (
                  <Badge key={t} tone="success" dot={false}>
                    <Sprout size={11} aria-hidden /> {t}
                  </Badge>
                ))}
                {customer.preferred_machinery && (
                  <Badge tone="earth" dot={false}>
                    <Tractor size={11} aria-hidden /> {customer.preferred_machinery}
                  </Badge>
                )}
              </div>
            )}
          </div>
        </div>
      </Card>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {canSeeInvoices && (
          <>
            <StatCard
              label="Outstanding"
              icon={<Wallet size={18} />}
              iconTone={summary.outstanding > 0 ? "danger" : "success"}
              value={<span className={summary.outstanding > 0 ? "text-danger-ink" : undefined}>{formatINR(summary.outstanding)}</span>}
              hint="Unpaid on non-cancelled invoices"
            />
            <StatCard
              label="Total billed"
              icon={<Receipt size={18} />}
              value={formatINR(summary.billed)}
              hint={`${summary.invoiceCount} invoice${summary.invoiceCount === 1 ? "" : "s"}`}
              href={tabHref("purchases")}
            />
          </>
        )}
        <StatCard label="Open enquiries" icon={<Briefcase size={18} />} iconTone="info" value={summary.openEnquiries} href={tabHref("enquiries")} />
        <StatCard label="Service jobs" icon={<Wrench size={18} />} iconTone="warning" value={summary.serviceJobs} href={tabHref("service")} />
      </div>

      <Tabs
        className="mb-5"
        label="Customer sections"
        active={tab}
        items={tabs.map(([key, label]) => ({
          label,
          value: key,
          href: tabHref(key),
          count: key === "purchases" ? summary.invoiceCount : key === "service" ? summary.serviceJobs : undefined,
        }))}
      />

      {tab === "overview" && <Overview customer={customer} canEnquire={canEnquire} canSeeJobs={canSeeJobs} />}
      {tab === "purchases" && canSeeInvoices && <Purchases customerId={id} canLink={canSeeInvoices} />}
      {tab === "enquiries" && <Enquiries customerId={id} canLink={canEnquire} canCreate={canEnquire} />}
      {tab === "service" && <ServiceJobs customerId={id} canLink={canSeeJobs} />}
    </>
  );
}

function Overview({ customer, canEnquire, canSeeJobs }: { customer: Customer; canEnquire: boolean; canSeeJobs: boolean }) {
  const db = getDb();
  const enquiries = listEnquiries(db, { customerId: customer.id }, 3, 0);
  const jobs = getCustomerServiceJobs(db, customer.id).slice(0, 3);
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <Card title="Profile" className="lg:col-span-2">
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
      </Card>

      <div className="space-y-5">
        <Card title="Latest enquiries" padding="none">
          {enquiries.length === 0 ? (
            <EmptyState title="No enquiries yet" hint="Record one to track this customer's interest." />
          ) : (
            <ul className="divide-y divide-line-soft">
              {enquiries.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    {canEnquire ? (
                      <Link href={`/enquiries/${e.id}`} className="block truncate text-body font-medium text-ink hover:text-brand-700 hover:underline">
                        {e.product_name ?? "Product not decided"}
                      </Link>
                    ) : (
                      <span className="block truncate text-body font-medium text-ink">{e.product_name ?? "Product not decided"}</span>
                    )}
                    <span className="text-small text-muted">{formatDate(e.created_at)}</span>
                  </div>
                  <EnquiryStatusBadge status={e.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Latest service jobs" padding="none">
          {jobs.length === 0 ? (
            <EmptyState title="No service jobs" hint="Job cards opened for this customer will appear here." />
          ) : (
            <ul className="divide-y divide-line-soft">
              {jobs.map((j) => (
                <li key={j.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    {canSeeJobs ? (
                      <Link href={`/service/jobs/${j.id}`} className="block truncate text-body font-medium text-ink hover:text-brand-700 hover:underline">{j.job_no}</Link>
                    ) : (
                      <span className="block truncate text-body font-medium text-ink">{j.job_no}</span>
                    )}
                    <span className="text-small text-muted">{j.machine ?? "Machine not recorded"}</span>
                  </div>
                  <StatusBadge status={j.status} scope="job" />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function Purchases({ customerId, canLink }: { customerId: number; canLink: boolean }) {
  const invoices = getCustomerPurchases(getDb(), customerId);
  if (invoices.length === 0) {
    return (
      <Card>
        <EmptyState compact={false} icon={<Receipt />} title="No purchases yet" hint="Invoices raised for this customer will appear here." />
      </Card>
    );
  }
  return (
    <div className="space-y-4">
      {invoices.map((inv) => (
        <TableCard
          key={inv.id}
          toolbar={
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex flex-wrap items-center gap-2">
                {canLink ? (
                  <Link href={`/sales/invoices/${inv.id}`} className="text-section text-brand-700 hover:underline">{inv.no}</Link>
                ) : (
                  <span className="text-section text-ink">{inv.no}</span>
                )}
                <StatusBadge status={inv.status} />
                <span className="text-small text-muted">{formatDate(inv.date)}</span>
              </span>
              <span className="text-body text-stone-700 tabular-nums">
                {formatINR(inv.total)}
                {inv.status !== "cancelled" && inv.total - inv.paid > 0 && (
                  <span className="ml-2 font-medium text-danger-ink">due {formatINR(inv.total - inv.paid)}</span>
                )}
              </span>
            </div>
          }
        >
          <Table dense>
            <THead>
              <TR>
                <TH>Item</TH>
                <TH numeric>Qty</TH>
                <TH numeric>Rate</TH>
                <TH numeric>Total</TH>
              </TR>
            </THead>
            <TBody>
              {inv.items.map((it) => (
                <TR key={it.id}>
                  <TD>{it.description}</TD>
                  <TD numeric>{it.qty}</TD>
                  <TD numeric>{formatINR(it.rate)}</TD>
                  <TD numeric>{formatINR(it.total)}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </TableCard>
      ))}
    </div>
  );
}

function Enquiries({ customerId, canLink, canCreate }: { customerId: number; canLink: boolean; canCreate: boolean }) {
  const rows = listEnquiries(getDb(), { customerId }, 100, 0);
  return (
    <TableCard>
      <Table>
        <THead>
          <TR>
            <TH>Date</TH>
            <TH>Product</TH>
            <TH>Source</TH>
            <TH>Status</TH>
            <TH numeric>Budget</TH>
            <TH>Assigned to</TH>
          </TR>
        </THead>
        <TBody>
          {rows.length === 0 && (
            <EmptyRow
              cols={6}
              title="No enquiries yet"
              action={canCreate ? <ButtonLink href={`/enquiries/new?customer=${customerId}`} size="sm">New enquiry</ButtonLink> : undefined}
            >
              Record an enquiry to start tracking this customer&apos;s interest.
            </EmptyRow>
          )}
          {rows.map((e) => (
            <TR key={e.id}>
              <TD className="whitespace-nowrap">
                {canLink ? (
                  <Link href={`/enquiries/${e.id}`} className="font-medium text-brand-700 hover:underline">{formatDate(e.created_at)}</Link>
                ) : (
                  formatDate(e.created_at)
                )}
              </TD>
              <TD>{e.product_name ?? <span className="text-faint">&mdash;</span>}</TD>
              <TD className="text-muted">{sourceLabel(e.source)}</TD>
              <TD><EnquiryStatusBadge status={e.status} /></TD>
              <TD numeric>{e.budget !== null ? formatINR(e.budget) : <span className="text-faint">&mdash;</span>}</TD>
              <TD>{e.assigned_name ?? <span className="text-faint">&mdash;</span>}</TD>
            </TR>
          ))}
        </TBody>
      </Table>
    </TableCard>
  );
}

function ServiceJobs({ customerId, canLink }: { customerId: number; canLink: boolean }) {
  const jobs = getCustomerServiceJobs(getDb(), customerId);
  return (
    <TableCard>
      <Table>
        <THead>
          <TR>
            <TH>Job no.</TH>
            <TH>Opened</TH>
            <TH>Machine</TH>
            <TH>Complaint</TH>
            <TH>Type</TH>
            <TH>Status</TH>
            <TH numeric>Total</TH>
          </TR>
        </THead>
        <TBody>
          {jobs.length === 0 && (
            <EmptyRow cols={7} title="No service jobs">
              Job cards opened for this customer will appear here.
            </EmptyRow>
          )}
          {jobs.map((j) => (
            <TR key={j.id}>
              <TD className="whitespace-nowrap">
                {canLink ? (
                  <Link href={`/service/jobs/${j.id}`} className="font-medium text-brand-700 hover:underline">{j.job_no}</Link>
                ) : (
                  j.job_no
                )}
              </TD>
              <TD className="whitespace-nowrap text-muted">{formatDate(j.opened_at)}</TD>
              <TD>{j.machine ?? <span className="text-faint">&mdash;</span>}</TD>
              <TD className="max-w-xs truncate" title={j.complaint}>{j.complaint}</TD>
              <TD className="capitalize text-muted">{j.type.replace("_", " ")}</TD>
              <TD><StatusBadge status={j.status} scope="job" /></TD>
              <TD numeric>{formatINR(j.total)}</TD>
            </TR>
          ))}
        </TBody>
      </Table>
    </TableCard>
  );
}
