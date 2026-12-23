import { PageHeader } from "@/components/ui";
import { SupplierForm } from "@/components/procurement/SupplierForm";
import { requirePerm } from "@/lib/auth";

export const metadata = { title: "Add supplier" };

export default async function NewSupplierPage() {
  await requirePerm("suppliers.manage");
  return (
    <>
      <PageHeader title="Add supplier" />
      <SupplierForm />
    </>
  );
}
