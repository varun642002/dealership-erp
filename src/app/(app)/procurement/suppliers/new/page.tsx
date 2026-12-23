import { PageHeader } from "@/components/ui";
import { SupplierForm } from "@/components/procurement/SupplierForm";
import { requirePerm } from "@/lib/auth";

export const metadata = { title: "Add supplier" };

export default async function NewSupplierPage() {
  await requirePerm("suppliers.manage");
  return (
    <>
      <PageHeader
        title="Add supplier"
        description="Record who you buy from. You can link products and raise purchase orders afterwards."
        backHref="/procurement/suppliers"
        backLabel="Suppliers"
      />
      <SupplierForm />
    </>
  );
}
