import { PageHeader } from "@/components/ui";
import { CategoriesManager } from "@/components/products/CategoriesManager";
import { requirePerm } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { can } from "@/lib/permissions";
import { listCategories } from "@/lib/products";

export const metadata = { title: "Product categories" };

export default async function CategoriesPage() {
  const user = await requirePerm("catalog.view");
  return (
    <>
      <PageHeader
        backHref="/products"
        backLabel="Products"
        title="Product categories"
        description="Group machinery and spare parts for browsing, quotations and reports."
      />
      <div className="max-w-3xl">
        <CategoriesManager categories={listCategories(getDb())} canEdit={can(user.role, "catalog.edit")} />
      </div>
    </>
  );
}
