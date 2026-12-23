import { EnquiryForm } from "@/components/crm/EnquiryForm";
import { first } from "@/components/crm/Display";
import { PageHeader } from "@/components/ui";
import { requirePerm } from "@/lib/auth";
import { getAssignableUsers, getCustomerOptions, getProductOptions } from "@/lib/crm";
import { getDb } from "@/lib/db";
import { can } from "@/lib/permissions";

export const metadata = { title: "New enquiry" };

export default async function NewEnquiryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePerm("enquiries.manage");
  const preset = Number.parseInt(first((await searchParams).customer), 10) || null;
  const db = getDb();
  const users = getAssignableUsers(db);
  return (
    <>
      <PageHeader backHref="/enquiries" backLabel="All enquiries" title="New enquiry" description="Capture who is asking, what they want and who will follow up." />
      <div className="max-w-3xl">
        <EnquiryForm
          customers={getCustomerOptions(db).map((c) => ({ id: c.id, label: c.label }))}
          products={getProductOptions(db).map((p) => ({ id: p.id, label: p.name }))}
          users={users.map((u) => ({ id: u.id, label: u.name }))}
          presetCustomerId={preset}
          canCreateCustomer={can(user.role, "customers.edit")}
          defaultAssignee={users.some((u) => u.id === user.id) ? user.id : null}
        />
      </div>
    </>
  );
}
