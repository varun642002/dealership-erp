import Link from "next/link";
import { Plus } from "lucide-react";
import { Badge, ButtonLink, Card, EmptyRow, Input, PageHeader, Select, Table, TBody, TD, TH, THead, TR, buttonClass } from "@/components/ui";
import { StockBadge } from "@/components/inventory/StockBadge";
import { requirePerm } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { getDb } from "@/lib/db";
import { formatINR, formatNumber } from "@/lib/money";
import { can } from "@/lib/permissions";
import { listCategories, listProducts } from "@/lib/products";

export const metadata = { title: "Products" };

type SP = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function ProductsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requirePerm("catalog.view");
  const sp = await searchParams;
  const q = (first(sp.q) ?? "").trim().slice(0, 80);
  const kindRaw = first(sp.kind);
  const kind = kindRaw === "machine" || kindRaw === "part" ? kindRaw : null;
  const cat = Number(first(sp.category));
  const categoryId = Number.isInteger(cat) && cat > 0 ? cat : null;
  const statusRaw = first(sp.status);
  const status = statusRaw === "inactive" || statusRaw === "all" ? statusRaw : "active";

  const db = getDb();
  const canEdit = can(user.role, "catalog.edit");
  const categories = listCategories(db);
  const rows = listProducts(db, { q, kind, categoryId, status });

  const tabHref = (k: "machine" | "part" | null) => {
    const p = new URLSearchParams();
    if (k) p.set("kind", k);
    if (q) p.set("q", q);
    if (status !== "active") p.set("status", status);
    return `/products${p.size ? `?${p}` : ""}`;
  };
  const tabs = [
    { label: "All", k: null },
    { label: "Machinery", k: "machine" as const },
    { label: "Spare parts", k: "part" as const },
  ];
  const visibleCategories = categories.filter((c) => !kind || c.kind === kind);
  const filtered = !!(q || categoryId || status !== "active");

  return (
    <>
      <PageHeader
        title="Machinery & products"
        description="Tractors, implements and spare parts with pricing, GST and stock levels."
        actions={
          <>
            <ButtonLink href="/products/categories" variant="secondary">Categories</ButtonLink>
            {canEdit && (
              <ButtonLink href="/products/new">
                <Plus size={16} /> New product
              </ButtonLink>
            )}
          </>
        }
      />

      <nav aria-label="Product type" className="mb-4 flex gap-1 border-b border-stone-200">
        {tabs.map((t) => (
          <Link
            key={t.label}
            href={tabHref(t.k)}
            aria-current={t.k === kind ? "page" : undefined}
            className={cn(
              "border-b-2 px-3 py-2 text-sm font-medium transition-colors",
              t.k === kind ? "border-brand-600 text-brand-700" : "border-transparent text-stone-500 hover:text-stone-800",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      <Card>
        <form method="get" className="flex flex-wrap items-end gap-3 border-b border-stone-100 p-4">
          {kind && <input type="hidden" name="kind" value={kind} />}
          <div className="min-w-48 flex-1">
            <label htmlFor="q" className="mb-1 block text-xs font-medium text-stone-600">Search</label>
            <Input id="q" name="q" defaultValue={q} placeholder="Name, SKU, brand or model" />
          </div>
          <div>
            <label htmlFor="category" className="mb-1 block text-xs font-medium text-stone-600">Category</label>
            <Select id="category" name="category" defaultValue={categoryId ?? ""}>
              <option value="">All categories</option>
              {visibleCategories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </Select>
          </div>
          {canEdit && (
            <div>
              <label htmlFor="status" className="mb-1 block text-xs font-medium text-stone-600">Status</label>
              <Select id="status" name="status" defaultValue={status}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="all">All</option>
              </Select>
            </div>
          )}
          <button type="submit" className={buttonClass("primary")}>Filter</button>
          {filtered && <ButtonLink href={tabHref(null).split("?")[0] + (kind ? `?kind=${kind}` : "")} variant="ghost">Clear</ButtonLink>}
        </form>

        <Table>
          <THead>
            <tr>
              <TH>Product</TH>
              <TH>Category</TH>
              <TH>Spec</TH>
              <TH className="text-right">Selling price</TH>
              {canEdit && <TH className="text-right">Purchase price</TH>}
              <TH className="text-right">GST</TH>
              <TH className="text-right">Stock</TH>
              <TH>Level</TH>
            </tr>
          </THead>
          <TBody>
            {rows.length === 0 && (
              <EmptyRow cols={canEdit ? 8 : 7}>
                {filtered ? "No products match these filters." : "No products yet."}
                {canEdit && !filtered && (
                  <>
                    {" "}
                    <Link href="/products/new" className="text-brand-700 hover:underline">Add the first product</Link>.
                  </>
                )}
              </EmptyRow>
            )}
            {rows.map((p) => (
              <TR key={p.id} className={p.active ? undefined : "opacity-60"}>
                <TD>
                  <Link href={`/products/${p.id}`} className="font-medium text-stone-900 hover:text-brand-700">
                    {p.name}
                  </Link>
                  <div className="text-xs text-stone-500">
                    {p.sku}
                    {!p.active && " - inactive"}
                  </div>
                </TD>
                <TD>
                  <Badge tone={p.kind === "machine" ? "earth" : "blue"}>{p.category}</Badge>
                </TD>
                <TD className="text-stone-600">{[p.brand, p.hp ? `${p.hp} HP` : p.capacity && p.capacity !== "-" ? p.capacity : null].filter(Boolean).join(" - ") || "-"}</TD>
                <TD className="text-right tabular-nums">{formatINR(p.base_price)}</TD>
                {canEdit && <TD className="text-right tabular-nums text-stone-600">{formatINR(p.purchase_price)}</TD>}
                <TD className="text-right tabular-nums">{p.gst_rate}%</TD>
                <TD className="text-right font-semibold tabular-nums">{formatNumber(p.stock_qty)}</TD>
                <TD>
                  <StockBadge product={p} />
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>
    </>
  );
}
