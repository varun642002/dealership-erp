import { notFound } from "next/navigation";
import { CustomerForm } from "@/components/crm/CustomerForm";
import { PageHeader } from "@/components/ui";
import { requirePerm } from "@/lib/auth";
import { customerCode, getCustomerById } from "@/lib/crm";
import { getDb } from "@/lib/db";
import { getDealerState } from "@/lib/settings";

export const metadata = { title: "Edit customer" };

export default async function EditCustomerPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePerm("customers.edit");
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const db = getDb();
  const customer = getCustomerById(db, id);
  if (!customer) notFound();
  return (
    <>
      <PageHeader backHref={`/customers/${customer.id}`} backLabel="Back to customer" title={`Edit ${customer.name}`} description={customerCode(customer.id)} />
      <div className="max-w-3xl">
        <CustomerForm initial={customer} defaultState={getDealerState(db)} />
      </div>
    </>
  );
}
