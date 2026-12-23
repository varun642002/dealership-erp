import { PoForm, type PoFormInitial, type PoProduct } from "@/components/procurement/PoForm";
import { PageHeader } from "@/components/ui";
import { requirePerm } from "@/lib/auth";
import { all, get, getDb } from "@/lib/db";

export const metadata = { title: "New purchase order" };

type Search = { product?: string; qty?: string; supplier?: string };

export default async function NewOrderPage({ searchParams }: { searchParams: Promise<Search> }) {
  await requirePerm("purchases.manage");
  const sp = await searchParams;
  const db = getDb();

  const suppliers = all<{ id: number; name: string }>(db, "SELECT id, name FROM suppliers ORDER BY name");
  const links = all<{ supplier_id: number; product_id: number }>(db, "SELECT supplier_id, product_id FROM supplier_products");
  const products: PoProduct[] = all<{
    id: number;
    sku: string;
    name: string;
    supplier_id: number | null;
    purchase_price: number;
    serialized: number;
    stock_qty: number;
  }>(db, "SELECT id, sku, name, supplier_id, purchase_price, serialized, stock_qty FROM products WHERE active = 1 ORDER BY name").map((p) => ({
    id: p.id,
    sku: p.sku,
    name: p.name,
    supplierId: p.supplier_id,
    supplierIds: [...new Set([...(p.supplier_id ? [p.supplier_id] : []), ...links.filter((l) => l.product_id === p.id).map((l) => l.supplier_id)])],
    purchasePrice: p.purchase_price,
    serialized: p.serialized === 1,
    stock: p.stock_qty,
  }));

  const initial: PoFormInitial = { supplierId: null, source: "manual", lines: [] };
  const wanted = /^\d+$/.test(sp.product ?? "") ? products.find((p) => p.id === Number(sp.product)) : undefined;
  if (wanted) {
    const qty = /^\d+$/.test(sp.qty ?? "") && Number(sp.qty) > 0 ? Math.min(Number(sp.qty), 100000) : 1;
    initial.supplierId = wanted.supplierId ?? wanted.supplierIds[0] ?? null;
    initial.source = "reorder_recommendation";
    initial.lines = [{ productId: wanted.id, qty, unitCost: wanted.purchasePrice }];
  } else if (/^\d+$/.test(sp.supplier ?? "") && get(db, "SELECT 1 AS x FROM suppliers WHERE id = ?", Number(sp.supplier))) {
    initial.supplierId = Number(sp.supplier);
  }

  return (
    <>
      <PageHeader
        title="New purchase order"
        backHref="/procurement/orders"
        backLabel="Purchase orders"
        description={wanted ? `Pre-filled from a reorder recommendation for ${wanted.name}. Review the quantity and cost before saving.` : "Choose a supplier and the items to order."}
      />
      <PoForm suppliers={suppliers} products={products} initial={initial} />
    </>
  );
}
