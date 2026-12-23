import bcrypt from "bcryptjs";
import { run, type DB } from "@/lib/db";
import { DEMO_LOGIN_PASSWORD, isDemoMode } from "@/lib/demo";

const USERS = [
  ["Arun Kumar", "admin@demo.in", "admin"],
  ["Meenakshi Sundaram", "manager@demo.in", "manager"],
  ["Karthik Rajan", "sales@demo.in", "sales"],
  ["Ravi Shankar", "inventory@demo.in", "inventory"],
  ["Senthil Murugan", "service@demo.in", "service"],
  ["Lakshmi Priya", "accounts@demo.in", "accounts"],
] as const;

const SETTINGS: Record<string, string> = {
  dealer_name: "Demo Agro Tractors",
  dealer_state: "Tamil Nadu",
  dealer_gstin: "33AABCD1234E1Z5",
  dealer_address: "No. 42, Salem Main Road, Attur, Salem District, Tamil Nadu - 636102",
  dealer_phone: "04282 255 100",
  dealer_email: "sales@demoagrotractors.example",
  default_warranty_months: "24",
  quotation_validity_days: "15",
};

export async function seed(db: DB): Promise<void> {
  if (isDemoMode()) {
    const hash = bcrypt.hashSync(DEMO_LOGIN_PASSWORD, 10);
    for (const [name, email, role] of USERS) {
      run(db, "INSERT INTO users(name, email, password_hash, role) VALUES(?,?,?,?)", name, email, hash, role);
    }
  } else {
    const email = (process.env.ERP_ADMIN_EMAIL ?? "").trim().toLowerCase();
    const initial = process.env.ERP_ADMIN_PASSWORD ?? "";
    if (email && initial) {
      run(
        db,
        "INSERT INTO users(name, email, password_hash, role, must_change_pw) VALUES(?,?,?,?,1)",
        "Administrator",
        email,
        bcrypt.hashSync(initial, 10),
        "admin",
      );
    } else {
      console.warn("[seed] No users created: set ERP_ADMIN_EMAIL and ERP_ADMIN_PASSWORD (or ERP_SEED_DEMO=1 for demo data) and restart the server.");
    }
  }
  for (const [k, v] of Object.entries(SETTINGS)) {
    run(db, "INSERT OR IGNORE INTO settings(key, value) VALUES(?,?)", k, v);
  }
}
