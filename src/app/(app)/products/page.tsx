import Link from "next/link";
import { LayoutGrid, List, PackageSearch, Plus, Tags } from "lucide-react";
import { Badge, Button, ButtonLink, EmptyState, FilterBar, FilterChip, FilterSelect, PageHeader, ResultCount, SearchInput, Table, TableCard, TBody, TD, TH, THead, TR, Tabs } from "@/components/ui";
import { StockBadge } from "@/components/inventory/StockBadge";
import { StockBar } from "@/components/inventory/StockBar";
import { ProductCard, ProductTile } from "@/components/products/ProductTile";
import { requirePerm } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { getDb } from "@/lib/db";
import { formatINR } from "@/lib/money";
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
  const view = first(sp.view) === "cards" ? "cards" : "table";

  const db = getDb();
  const canEdit = can(user.role, "catalog.edit");
  const categories = listCategories(db);
  const rows = listProducts(db, { q, kind, categoryId, status });
  const forCounts = listProducts(db, { q, status });
  const machineCount = forCounts.filter((p) => p.kind === "machine").length;
  const partCount = forCounts.length - machineCount;

  const href = (o: { kind?: "machine" | "part" | null; category?: number | null; view?: "cards" | "table" }) => {
    const k = o.kind === undefined ? kind : o.kind;
    const c = o.category === undefined ? categoryId : o.category;
    const v = o.view ?? view;
    const p = new URLSearchParams();
    if (k) p.set("kind", k);
    if (c) p.set("category", String(c));
    if (q) p.set("q", q);
    if (status !== "active") p.set("status", status);
    if (v === "cards") p.set("view", "cards");
    return `/products${p.size ? `?${p}` : ""}`;
  };
  const visibleCategories = categories.filter((c) => !kind || c.kind === kind);
  const filtered = !!(q || categoryId || status !== "active");
  const clearParams = new URLSearchParams();
  if (kind) clearParams.set("kind", kind);
  if (view === "cards") clearParams.set("view", "cards");
  const clearHref = `/products${clearParams.size ? `?${clearParams}` : ""}`;

  const spec = (p: (typeof rows)[number]) => [p.brand, p.hp ? `${p.hp} HP` : p.capacity && p.capacity !== "-" ? p.capacity : null].filter(Boolean).join(" - ");

  const empty = (
    <EmptyState
      icon={<PackageSearch />}
      title={filtered ? "No products match these filters" : kind ? "No products in this group yet" : "No products yet"}
      description={filtered ? "Try a different search, or clear the filters to see everything." : "Add tractors, implements and spare parts to start quoting and tracking stock."}
      action={
        filtered ? (
          <ButtonLink href={clearHref} variant="secondary" size="sm">
            Clear filters
          </ButtonLink>
        ) : canEdit ? (
          <ButtonLink href="/products/new" size="sm">
            <Plus size={14} /> Add the first product
          </ButtonLink>
        ) : undefined
      }
    />
  );

  return (
    <>
      <PageHeader
        title="Machinery & products"
        description="Tractors, implements and spare parts with pricing, GST and stock levels."
        actions={
          <>
            <ButtonLink href="/products/categories" variant="secondary">
              <Tags size={16} /> Categories
            </ButtonLink>
            {canEdit && (
              <ButtonLink href="/products/new">
                <Plus size={16} /> New product
              </ButtonLink>
            )}
          </>
        }
        tabs={
          <Tabs
            label="Product type"
            active={kind ?? "all"}
            items={[
              { label: "All", value: "all", href: href({ kind: null, category: null }), count: forCounts.length },
              { label: "Machinery", value: "machine", href: href({ kind: "machine", category: null }), count: machineCount },
              { label: "Spare parts", value: "part", href: href({ kind: "part", category: null }), count: partCount },
            ]}
          />
        }
      />

      <TableCard
        toolbar={
          <div className="space-y-3">
            <FilterBar>
              {kind && <input type="hidden" name="kind" value={kind} />}
              {categoryId && <input type="hidden" name="category" value={categoryId} />}
              {view === "cards" && <input type="hidden" name="view" value="cards" />}
              <SearchInput name="q" defaultValue={q} placeholder="Search name, SKU, brand or model" />
              {canEdit && (
                <FilterSelect name="status" aria-label="Status" defaultValue={status}>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="all">All statuses</option>
                </FilterSelect>
              )}
              <Button type="submit" variant="secondary">Filter</Button>
              {filtered && <ButtonLink href={clearHref} variant="ghost">Clear</ButtonLink>}
              <ResultCount>{rows.length} {rows.length === 1 ? "product" : "products"}</ResultCount>
              <div role="group" aria-label="Layout" className="flex items-center rounded-lg border border-line-strong bg-surface p-0.5">
                {(
                  [
                    { v: "table", label: "Table view", icon: <List size={16} /> },
                    { v: "cards", label: "Card view", icon: <LayoutGrid size={16} /> },
                  ] as const
                ).map((o) => (
                  <Link
                    key={o.v}
                    href={href({ view: o.v })}
                    aria-label={o.label}
                    title={o.label}
                    aria-current={view === o.v ? "true" : undefined}
                    className={cn(
                      "flex size-8 items-center justify-center rounded-md transition-colors",
                      view === o.v ? "bg-brand-600 text-white shadow-sm" : "text-muted hover:bg-stone-100 hover:text-ink",
                    )}
                  >
                    {o.icon}
                  </Link>
                ))}
              </div>
            </FilterBar>
            {visibleCategories.length > 0 && (
              <div className="flex flex-wrap gap-2" role="group" aria-label="Categories">
                <FilterChip href={href({ category: null })} active={!categoryId}>
                  All categories
                </FilterChip>
                {visibleCategories.map((c) => (
                  <FilterChip key={c.id} href={href({ category: c.id })} active={categoryId === c.id} count={c.products}>
                    {c.name}
                  </FilterChip>
                ))}
              </div>
            )}
          </div>
        }
      >
        {rows.length === 0 ? (
          empty
        ) : view === "cards" ? (
          <div className="grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {rows.map((p) => (
              <ProductCard key={p.id} p={{ ...p, spec: spec(p) }} />
            ))}
          </div>
        ) : (
          <Table stickyHeader>
            <THead>
              <tr>
                <TH>Product</TH>
                <TH>Category</TH>
                <TH>Spec</TH>
                <TH numeric>Selling price</TH>
                {canEdit && <TH numeric>Purchase price</TH>}
                <TH numeric>GST</TH>
                <TH numeric>Stock</TH>
                <TH>Level</TH>
              </tr>
            </THead>
            <TBody>
              {rows.map((p) => (
                <TR key={p.id} className={p.active ? undefined : "opacity-60"}>
                  <TD>
                    <div className="flex items-center gap-3">
                      <ProductTile kind={p.kind} size="sm" />
                      <div className="min-w-0">
                        <Link href={`/products/${p.id}`} className="font-medium text-ink hover:text-brand-700">
                          {p.name}
                        </Link>
                        <div className="flex items-center gap-1.5 text-small text-muted">
                          {p.sku}
                          {!p.active && <Badge tone="neutral" size="sm" dot={false}>Inactive</Badge>}
                        </div>
                      </div>
                    </div>
                  </TD>
                  <TD>
                    <Badge tone={p.kind === "machine" ? "earth" : "info"} dot={false}>{p.category}</Badge>
                  </TD>
                  <TD className="text-muted">{spec(p) || "-"}</TD>
                  <TD numeric>{formatINR(p.base_price)}</TD>
                  {canEdit && <TD numeric className="text-muted">{formatINR(p.purchase_price)}</TD>}
                  <TD numeric>{p.gst_rate}%</TD>
                  <TD numeric>
                    <StockBar product={p} />
                  </TD>
                  <TD>
                    <StockBadge product={p} />
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </TableCard>
    </>
  );
}
