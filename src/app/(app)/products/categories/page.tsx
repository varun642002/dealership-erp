import { ButtonLink, PageHeader } from "@/components/ui";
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
        title="Product categories"
        description="Group machinery and spare parts for browsing, quotations and reports."
        actions={<ButtonLink href="/products" variant="ghost">Back to products</ButtonLink>}
      />
      <div className="max-w-3xl">
        <CategoriesManager categories={listCategories(getDb())} canEdit={can(user.role, "catalog.edit")} />
      </div>
    </>
  );
}
