import { ButtonLink, Card, CardBody, PageHeader } from "@/components/ui";
import { ProductForm } from "@/components/products/ProductForm";
import { requirePerm } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { listCategories, listSupplierOptions } from "@/lib/products";

export const metadata = { title: "New product" };

export default async function NewProductPage() {
  await requirePerm("catalog.edit");
  const db = getDb();
  return (
    <>
      <PageHeader
        title="New product"
        description="Add a machine, implement or spare part to the catalogue."
        actions={<ButtonLink href="/products" variant="ghost">Back to products</ButtonLink>}
      />
      <Card className="max-w-3xl">
        <CardBody>
          <ProductForm categories={listCategories(db)} suppliers={listSupplierOptions(db)} />
        </CardBody>
      </Card>
    </>
  );
}
