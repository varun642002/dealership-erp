import "server-only";
import { all, get, type DB } from "@/lib/db";
import { monthList, type DateRange } from "@/lib/dashboard/range";
import { RET_LINES, retUnits, retValue } from "@/lib/db/returns-sql";

const INV = "i.status <> 'cancelled' AND i.date >= ? AND i.date <= ?";
const INV_RI = INV.replace(/\bi\./g, "ri.");

/** Sales returns net out of units and revenue, attributed to the month/range of the ORIGINAL invoice (not the return date). */
const invUnits = (inv: string) => `(SELECT COALESCE(SUM(x.qty), 0) FROM invoice_items x WHERE x.invoice_id = ${inv}.id)`;

export type SalesSummary = {
  invoices: number;
  total: number;
  taxable: number;
  units: number;
  avgInvoice: number;
  collected: number;
  outstanding: number;
  subsidy: number;
  loan: number;
};

export function salesSummary(db: DB, r: DateRange): SalesSummary {
  const a = get<{ n: number; total: number; taxable: number; paid: number; outstanding: number; subsidy: number; loan: number }>(
    db,
    `SELECT COUNT(*) AS n, COALESCE(SUM(i.total - ${retValue("i")}), 0) AS total, COALESCE(SUM(i.taxable), 0) AS taxable,
            COALESCE(SUM(MIN(i.paid, i.total)), 0) AS paid,
            COALESCE(SUM(MAX(0, i.total - i.paid - ${retValue("i")})), 0) AS outstanding, COALESCE(SUM(i.subsidy_amount), 0) AS subsidy,
            COALESCE(SUM(i.loan_amount), 0) AS loan
       FROM invoices i WHERE ${INV}`,
    r.from,
    r.to,
  )!;
  const u = get<{ units: number }>(
    db,
    `SELECT COALESCE(SUM(${invUnits("i")} - ${retUnits("i")}), 0) AS units FROM invoices i WHERE ${INV}`,
    r.from,
    r.to,
  )!;
  return {
    invoices: a.n,
    total: a.total,
    taxable: a.taxable,
    units: u.units,
    avgInvoice: a.n ? Math.round(a.total / a.n) : 0,
    collected: a.paid,
    outstanding: a.outstanding,
    subsidy: a.subsidy,
    loan: a.loan,
  };
}

export type SalesMonthRow = { month: string; invoices: number; units: number; revenue: number };

/** Zero-filled month rows across the range, oldest first. */
export function salesByMonth(db: DB, r: DateRange): SalesMonthRow[] {
  const rows = all<{ m: string; n: number; revenue: number }>(
    db,
    `SELECT substr(i.date, 1, 7) AS m, COUNT(*) AS n, SUM(i.total - ${retValue("i")}) AS revenue FROM invoices i WHERE ${INV} GROUP BY m`,
    r.from,
    r.to,
  );
  const units = all<{ m: string; units: number }>(
    db,
    `SELECT substr(i.date, 1, 7) AS m, SUM(${invUnits("i")} - ${retUnits("i")}) AS units FROM invoices i WHERE ${INV} GROUP BY m`,
    r.from,
    r.to,
  );
  const byM = new Map(rows.map((x) => [x.m, x]));
  const uM = new Map(units.map((x) => [x.m, x.units]));
  return monthList(r).map((month) => ({
    month,
    invoices: byM.get(month)?.n ?? 0,
    units: uM.get(month) ?? 0,
    revenue: byM.get(month)?.revenue ?? 0,
  }));
}

export type ProductSalesRow = { productId: number; sku: string; name: string; category: string; kind: string; units: number; revenue: number };

export function salesByProduct(db: DB, r: DateRange, o: { kind?: "machine" | "part"; limit?: number; orderBy?: "units" | "revenue" } = {}): ProductSalesRow[] {
  const order = o.orderBy === "units" ? "units DESC, revenue DESC" : "revenue DESC, units DESC";
  return all<{ product_id: number; sku: string; name: string; category: string; kind: string; units: number; revenue: number }>(
    db,
    `SELECT p.id AS product_id, p.sku, p.name, c.name AS category, c.kind,
            SUM(ii.qty) - (SELECT COALESCE(SUM(rl.ret_qty), 0) FROM ${RET_LINES} rl JOIN invoices ri ON ri.id = rl.invoice_id WHERE rl.product_id = p.id AND ${INV_RI}) AS units,
            SUM(ii.total) - (SELECT COALESCE(SUM(rl.ret_total), 0) FROM ${RET_LINES} rl JOIN invoices ri ON ri.id = rl.invoice_id WHERE rl.product_id = p.id AND ${INV_RI}) AS revenue
       FROM invoice_items ii
       JOIN invoices i ON i.id = ii.invoice_id
       JOIN products p ON p.id = ii.product_id
       JOIN categories c ON c.id = p.category_id
      WHERE ${INV} ${o.kind ? "AND c.kind = ?" : ""}
      GROUP BY p.id ORDER BY ${order}, p.name ${o.limit ? `LIMIT ${Math.floor(o.limit)}` : ""}`,
    r.from,
    r.to,
    r.from,
    r.to,
    r.from,
    r.to,
    ...(o.kind ? [o.kind] : []),
  ).map((x) => ({ productId: x.product_id, sku: x.sku, name: x.name, category: x.category, kind: x.kind, units: x.units, revenue: x.revenue }));
}

export type CategorySalesRow = { category: string; kind: string; units: number; revenue: number };

export function salesByCategory(db: DB, r: DateRange): CategorySalesRow[] {
  return all<CategorySalesRow>(
    db,
    `SELECT c.name AS category, c.kind,
            SUM(ii.qty) - (SELECT COALESCE(SUM(rl.ret_qty), 0) FROM ${RET_LINES} rl JOIN invoices ri ON ri.id = rl.invoice_id JOIN products rp ON rp.id = rl.product_id WHERE rp.category_id = c.id AND ${INV_RI}) AS units,
            SUM(ii.total) - (SELECT COALESCE(SUM(rl.ret_total), 0) FROM ${RET_LINES} rl JOIN invoices ri ON ri.id = rl.invoice_id JOIN products rp ON rp.id = rl.product_id WHERE rp.category_id = c.id AND ${INV_RI}) AS revenue
       FROM invoice_items ii
       JOIN invoices i ON i.id = ii.invoice_id
       JOIN products p ON p.id = ii.product_id
       JOIN categories c ON c.id = p.category_id
      WHERE ${INV}
      GROUP BY c.id ORDER BY revenue DESC, c.name`,
    r.from,
    r.to,
    r.from,
    r.to,
    r.from,
    r.to,
  );
}

export type GroupRow = { label: string; invoices: number; units: number; revenue: number; loan: number; subsidy: number };

function groupBy(db: DB, r: DateRange, expr: string, joinCustomer: boolean): GroupRow[] {
  return all<GroupRow>(
    db,
    `SELECT ${expr} AS label, COUNT(*) AS invoices,
            COALESCE(SUM(${invUnits("i")} - ${retUnits("i")}), 0) AS units,
            COALESCE(SUM(i.total - ${retValue("i")}), 0) AS revenue, COALESCE(SUM(i.loan_amount), 0) AS loan, COALESCE(SUM(i.subsidy_amount), 0) AS subsidy
       FROM invoices i ${joinCustomer ? "JOIN customers c ON c.id = i.customer_id" : ""}
      WHERE ${INV}
      GROUP BY label ORDER BY revenue DESC, label`,
    r.from,
    r.to,
  );
}

const FARMER_LABEL: Record<string, string> = {
  small_farmer: "Small farmer",
  large_farmer: "Large farmer",
  contractor: "Contractor",
  agri_business: "Agri business",
  institution: "Institution",
};

export function salesByCustomerType(db: DB, r: DateRange): GroupRow[] {
  return groupBy(db, r, "COALESCE(c.farmer_type, '')", true).map((x) => ({ ...x, label: FARMER_LABEL[x.label] ?? "Not specified" }));
}

export function salesByDistrict(db: DB, r: DateRange): GroupRow[] {
  return groupBy(db, r, "COALESCE(NULLIF(i.district, ''), NULLIF(c.district, ''), 'Not specified')", true);
}

const SALE_TYPE_LABEL: Record<string, string> = { cash: "Cash", credit: "Credit", finance: "Finance (loan)" };

export function salesBySaleType(db: DB, r: DateRange): GroupRow[] {
  return groupBy(db, r, "i.sale_type", false).map((x) => ({ ...x, label: SALE_TYPE_LABEL[x.label] ?? x.label }));
}

export type SubsidyRow = { scheme: string; invoices: number; subsidy: number };

export function subsidyByScheme(db: DB, r: DateRange): SubsidyRow[] {
  return all<SubsidyRow>(
    db,
    `SELECT COALESCE(NULLIF(i.subsidy_scheme, ''), 'Unspecified scheme') AS scheme, COUNT(*) AS invoices, SUM(i.subsidy_amount) AS subsidy
       FROM invoices i WHERE ${INV} AND i.subsidy_amount > 0 GROUP BY scheme ORDER BY subsidy DESC`,
    r.from,
    r.to,
  );
}
