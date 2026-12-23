import { notFound } from "next/navigation";
import { EnquiryForm } from "@/components/crm/EnquiryForm";
import { PageHeader } from "@/components/ui";
import { requirePerm } from "@/lib/auth";
import { getAssignableUsers, getEnquiry, getProductOptions } from "@/lib/crm";
import { getDb } from "@/lib/db";
import { can } from "@/lib/permissions";

export const metadata = { title: "Edit enquiry" };

export default async function EditEnquiryPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePerm("enquiries.manage");
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const db = getDb();
  const e = getEnquiry(db, id);
  if (!e) notFound();
  return (
    <>
      <PageHeader backHref={`/enquiries/${e.id}`} backLabel="Back to enquiry" title="Edit enquiry" description={`${e.customer_name} - ${e.customer_phone}`} />
      <div className="max-w-3xl">
        <EnquiryForm
          customers={[]}
          products={getProductOptions(db).map((p) => ({ id: p.id, label: p.name }))}
          users={getAssignableUsers(db).map((u) => ({ id: u.id, label: u.name }))}
          canCreateCustomer={can(user.role, "customers.edit")}
          defaultAssignee={null}
          initial={{
            id: e.id,
            customerLabel: `${e.customer_name} - ${e.customer_phone}`,
            product_id: e.product_id,
            source: e.source,
            budgetRupees: e.budget !== null ? e.budget / 100 : null,
            assigned_to: e.assigned_to,
          }}
        />
      </div>
    </>
  );
}
