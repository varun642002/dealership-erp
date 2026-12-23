import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { SupplierForm } from "@/components/procurement/SupplierForm";
import { requirePerm } from "@/lib/auth";
import { get, getDb } from "@/lib/db";

export const metadata = { title: "Edit supplier" };

export default async function EditSupplierPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePerm("suppliers.manage");
  const { id } = await params;
  const supplier = /^\d+$/.test(id)
    ? get<{ id: number; name: string; gstin: string | null; phone: string | null; state: string | null }>(
        getDb(),
        "SELECT id, name, gstin, phone, state FROM suppliers WHERE id = ?",
        Number(id),
      )
    : undefined;
  if (!supplier) notFound();
  return (
    <>
      <PageHeader title={`Edit ${supplier.name}`} description="Update contact and tax details." backHref={`/procurement/suppliers/${supplier.id}`} backLabel={supplier.name} />
      <SupplierForm supplier={supplier} />
    </>
  );
}
