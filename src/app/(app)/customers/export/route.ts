import { audit } from "@/lib/audit";
import { requirePerm } from "@/lib/auth";
import { csvCell, customerCode, farmerTypeLabel, listCustomers, FARMER_TYPES } from "@/lib/crm";
import { getDb } from "@/lib/db";
import { localDateOf } from "@/lib/dates";
import { can } from "@/lib/permissions";

export const dynamic = "force-dynamic";

const HEADERS = [
  "Customer ID", "Name", "Phone", "Email", "Village", "District", "State", "Farmer type", "Land (acres)",
  "Crops", "Preferred machinery", "GSTIN", "Outstanding (INR)", "Created",
];
const OUTSTANDING_COL = HEADERS.indexOf("Outstanding (INR)");

export async function GET(request: Request) {
  const user = await requirePerm("sales.view");
  const withOutstanding = can(user.role, "payments.record");
  const sp = new URL(request.url).searchParams;
  const type = sp.get("type") ?? "";
  const filter = {
    q: sp.get("q") ?? "",
    farmerType: (FARMER_TYPES as readonly string[]).includes(type) ? type : "",
    district: sp.get("district") ?? "",
  };
  const db = getDb();
  const rows = listCustomers(db, filter, 100000, 0);
  const keep = <T>(cells: T[]) => (withOutstanding ? cells : cells.filter((_, i) => i !== OUTSTANDING_COL));
  const lines = [keep(HEADERS).map(csvCell).join(",")];
  for (const c of rows) {
    lines.push(
      keep([
        customerCode(c.id), c.name, c.phone, c.email, c.village, c.district, c.state, c.farmer_type ? farmerTypeLabel(c.farmer_type) : "",
        c.land_acres, c.crops, c.preferred_machinery, c.gstin, (c.outstanding / 100).toFixed(2), localDateOf(c.created_at),
      ]).map(csvCell).join(","),
    );
  }
  audit(db, {
    userId: user.id,
    userName: user.name,
    action: "customers.export",
    entity: "customer",
    detail: { rows: rows.length, filter, outstanding: withOutstanding },
  });
  return new Response("\uFEFF" + lines.join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="customers-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
