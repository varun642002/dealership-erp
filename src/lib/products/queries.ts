import "server-only";
import { all, get, type DB } from "@/lib/db";

export type CategoryRow = { id: number; name: string; kind: "machine" | "part"; products: number };

export function listCategories(db: DB): CategoryRow[] {
  return all<CategoryRow>(
    db,
    `SELECT c.id, c.name, c.kind, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id) AS products
       FROM categories c ORDER BY c.kind, c.name`,
  );
}

export type SupplierOption = { id: number; name: string };

export function listSupplierOptions(db: DB): SupplierOption[] {
  return all<SupplierOption>(db, "SELECT id, name FROM suppliers ORDER BY name");
}

export type ProductFilters = {
  q?: string;
  categoryId?: number | null;
  kind?: "machine" | "part" | null;
  status?: "active" | "inactive" | "all";
};

export type ProductListRow = {
  id: number;
  sku: string;
  name: string;
  brand: string | null;
  model: string | null;
  hp: number | null;
  capacity: string | null;
  category: string;
  kind: "machine" | "part";
  serialized: number;
  base_price: number;
  purchase_price: number;
  gst_rate: number;
  stock_qty: number;
  reorder_level: number;
  safety_stock: number;
  active: number;
};

export function listProducts(db: DB, f: ProductFilters = {}): ProductListRow[] {
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (f.q?.trim()) {
    where.push("(p.name LIKE ? OR p.sku LIKE ? OR p.brand LIKE ? OR p.model LIKE ?)");
    const like = `%${f.q.trim()}%`;
    params.push(like, like, like, like);
  }
  if (f.categoryId) {
    where.push("p.category_id = ?");
    params.push(f.categoryId);
  }
  if (f.kind) {
    where.push("c.kind = ?");
    params.push(f.kind);
  }
  const status = f.status ?? "active";
  if (status === "active") where.push("p.active = 1");
  else if (status === "inactive") where.push("p.active = 0");
  return all<ProductListRow>(
    db,
    `SELECT p.id, p.sku, p.name, p.brand, p.model, p.hp, p.capacity, c.name AS category, c.kind, p.serialized, p.base_price,
            p.purchase_price, p.gst_rate, p.stock_qty, p.reorder_level, p.safety_stock, p.active
       FROM products p JOIN categories c ON c.id = p.category_id
      ${where.length ? "WHERE " + where.join(" AND ") : ""}
      ORDER BY c.kind, c.name, p.name`,
    ...params,
  );
}

export type ProductDetail = ProductListRow & {
  category_id: number;
  hsn: string | null;
  warranty_months: number;
  supplier_id: number | null;
  supplier: string | null;
  lead_time_days: number;
  opening_stock: number;
};

export function getProduct(db: DB, id: number): ProductDetail | undefined {
  return get<ProductDetail>(
    db,
    `SELECT p.id, p.sku, p.name, p.brand, p.model, p.hp, p.capacity, p.category_id, c.name AS category, c.kind, p.serialized, p.base_price,
            p.purchase_price, p.gst_rate, p.hsn, p.stock_qty, p.reorder_level, p.safety_stock, p.active, p.warranty_months,
            p.supplier_id, s.name AS supplier, p.lead_time_days, p.opening_stock
       FROM products p
       JOIN categories c ON c.id = p.category_id
       LEFT JOIN suppliers s ON s.id = p.supplier_id
      WHERE p.id = ?`,
    id,
  );
}

export type UnitRow = {
  id: number;
  serial_no: string | null;
  chassis_no: string;
  engine_no: string | null;
  mfg_year: number | null;
  status: "in_stock" | "reserved" | "sold" | "in_service";
  /** null unless the caller has catalog.edit and asked for it (landed cost never leaves the server otherwise) */
  cost: number | null;
};

export function listUnits(db: DB, productId: number, withCost = false): UnitRow[] {
  return all<UnitRow>(
    db,
    `SELECT id, serial_no, chassis_no, engine_no, mfg_year, status, ${withCost ? "cost" : "NULL AS cost"} FROM machine_units
      WHERE product_id = ?
      ORDER BY CASE status WHEN 'in_stock' THEN 0 WHEN 'reserved' THEN 1 WHEN 'in_service' THEN 2 ELSE 3 END, chassis_no`,
    productId,
  );
}
