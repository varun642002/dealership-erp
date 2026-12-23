import { CustomerForm } from "@/components/crm/CustomerForm";
import { PageHeader } from "@/components/ui";
import { requirePerm } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getDealerState } from "@/lib/settings";

export const metadata = { title: "New customer" };

export default async function NewCustomerPage() {
  await requirePerm("customers.edit");
  return (
    <>
      <PageHeader backHref="/customers" backLabel="All customers" title="New customer" description="Phone numbers are checked against existing customers to avoid duplicates." />
      <div className="max-w-3xl">
        <CustomerForm defaultState={getDealerState(getDb())} />
      </div>
    </>
  );
}
