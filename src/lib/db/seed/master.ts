import { get, run, type DB } from "@/lib/db";
import { moveStock } from "@/lib/db/stock";

const rs = (rupees: number) => rupees * 100;

const CATEGORIES = [
  ["Tractors", "machine"],
  ["Power tillers", "machine"],
  ["Harvesting equipment", "machine"],
  ["Rotavators", "machine"],
  ["Cultivators", "machine"],
  ["Seeders", "machine"],
  ["Ploughs", "machine"],
  ["Sprayers", "machine"],
  ["Other implements", "machine"],
  ["Spare parts & accessories", "part"],
] as const;

const SUPPLIERS = [
  ["Mahindra Farm Equipment Distributors", "33AAACM3025E1ZV", "9840011122", "Tamil Nadu"],
  ["Southern Implements Pvt Ltd", "33AADCS7788K1Z2", "9442233445", "Tamil Nadu"],
  ["Punjab Farm Machinery Co", "03AAECP5521M1Z9", "9815566778", "Punjab"],
  ["Bharat Lubricants & Spares", "29AAFCB4410D1Z6", "9886677889", "Karnataka"],
] as const;

type P = {
  sku: string; name: string; cat: string; brand: string; model: string; hp: number | null; capacity: string;
  price: number; costPct: number; gst: number; hsn: string; serialized: 0 | 1; openQty: number;
  reorder: number; safety: number; lead: number; warranty: number; supplier: number;
};
const p = (
  sku: string, name: string, cat: string, brand: string, model: string, hp: number | null, capacity: string,
  price: number, costPct: number, gst: number, hsn: string, serialized: 0 | 1, openQty: number,
  reorder: number, safety: number, lead: number, warranty: number, supplier: number,
): P => ({ sku, name, cat, brand, model, hp, capacity, price, costPct, gst, hsn, serialized, openQty, reorder, safety, lead, warranty, supplier });

const PRODUCTS: P[] = [
  p("TR-MH-575", "Mahindra 575 DI XP Plus", "Tractors", "Mahindra", "575 DI XP Plus", 47, "47 HP", 735000, 90, 12, "8701", 1, 0, 1, 1, 21, 24, 0),
  p("TR-SW-744", "Swaraj 744 FE", "Tractors", "Swaraj", "744 FE", 48, "48 HP", 789000, 89, 12, "8701", 1, 0, 1, 1, 21, 24, 0),
  p("TR-JD-5050", "John Deere 5050 D", "Tractors", "John Deere", "5050 D", 50, "50 HP", 895000, 91, 12, "8701", 1, 0, 1, 1, 28, 24, 1),
  p("TR-SN-745", "Sonalika DI 745 III", "Tractors", "Sonalika", "DI 745 III", 50, "50 HP", 768000, 88, 12, "8701", 1, 0, 1, 1, 21, 24, 1),
  p("TR-KB-MU4501", "Kubota MU4501 2WD", "Tractors", "Kubota", "MU4501", 45, "45 HP", 925000, 92, 12, "8701", 1, 0, 1, 1, 28, 24, 1),
  p("PT-VST-130", "VST Shakti MT 130 Power Tiller", "Power tillers", "VST Shakti", "MT 130", 13, "13 HP", 168000, 87, 12, "8432", 1, 0, 1, 1, 14, 12, 1),
  p("HV-RP-1800", "Paddy Reaper (self-propelled)", "Harvesting equipment", "Kartar", "Reaper 1.8", null, "1.8 m cut width", 295000, 86, 12, "8433", 0, 2, 1, 1, 30, 12, 2),
  p("IM-ROT-6", "Rotavator 6 ft (42 blades)", "Rotavators", "Fieldking", "RT-6", null, "1.8 m", 108000, 80, 12, "8432", 0, 6, 2, 1, 14, 12, 1),
  p("IM-CUL-9", "Spring Cultivator 9 tyne", "Cultivators", "Fieldking", "SC-9", null, "9 tyne", 28500, 78, 12, "8432", 0, 10, 3, 2, 14, 12, 1),
  p("IM-MBP-2", "MB Plough 2 bottom", "Ploughs", "Fieldking", "MB-2", null, "2 bottom", 42000, 79, 12, "8432", 0, 5, 2, 1, 14, 12, 1),
  p("IM-SDR-9", "Seed cum Fertilizer Drill 9 row", "Seeders", "Shaktiman", "SD-9", null, "9 row", 56000, 80, 12, "8432", 0, 4, 2, 1, 21, 12, 2),
  p("IM-SPR-400", "Tractor Mounted Boom Sprayer 400 L", "Sprayers", "Aspee", "BS-400", null, "400 L", 38500, 76, 12, "8424", 0, 5, 2, 1, 21, 12, 2),
  p("IM-TRL-2T", "Tractor Trailer 2 tonne (tipping)", "Other implements", "Dasmesh", "TR-2T", null, "2 t", 118000, 82, 12, "8716", 0, 3, 1, 1, 14, 12, 2),
  p("SP-OIL-15W40", "Engine Oil 15W-40 (5 L)", "Spare parts & accessories", "Servo", "15W-40", null, "5 L", 2450, 78, 18, "2710", 0, 40, 12, 8, 7, 0, 3),
  p("SP-FIL-OIL", "Oil Filter", "Spare parts & accessories", "Donaldson", "OF-575", null, "-", 520, 70, 18, "8421", 0, 30, 10, 6, 7, 0, 3),
  p("SP-FIL-AIR", "Air Filter Element", "Spare parts & accessories", "Donaldson", "AF-575", null, "-", 680, 70, 18, "8421", 0, 25, 8, 5, 7, 0, 3),
  p("SP-CLU-PLT", "Clutch Plate Assembly", "Spare parts & accessories", "Valeo", "CP-12", null, "12 inch", 3200, 72, 18, "8708", 0, 8, 3, 2, 10, 6, 0),
  p("SP-HYD-PIPE", "Hydraulic Pipe (lift line)", "Spare parts & accessories", "Gates", "HP-L2", null, "-", 950, 68, 18, "4009", 0, 15, 5, 3, 10, 3, 3),
  p("SP-HYD-PMP", "Hydraulic Pump", "Spare parts & accessories", "Bosch", "HP-35", null, "35 cc", 14500, 76, 18, "8413", 0, 3, 2, 1, 14, 12, 0),
  p("SP-TYR-R28", "Rear Tyre 13.6-28 (12 ply)", "Spare parts & accessories", "CEAT", "R28", null, "13.6-28", 14800, 78, 18, "4011", 0, 6, 2, 1, 10, 6, 0),
];

// product sku, chassis no, engine no, mfg year
const UNITS: [string, string, string, number][] = [
  ["TR-MH-575", "MH575A0001", "EN-575-10231", 2026],
  ["TR-MH-575", "MH575A0002", "EN-575-10232", 2026],
  ["TR-MH-575", "MH575A0003", "EN-575-10233", 2026],
  ["TR-SW-744", "SW744B0101", "EN-744-20871", 2026],
  ["TR-SW-744", "SW744B0102", "EN-744-20872", 2025],
  ["TR-JD-5050", "JD5050C0501", "EN-5050-33112", 2026],
  ["TR-JD-5050", "JD5050C0502", "EN-5050-33113", 2026],
  ["TR-SN-745", "SN745D0777", "EN-745-45501", 2026],
  ["TR-KB-MU4501", "KB4501E0042", "EN-4501-55020", 2026],
  ["PT-VST-130", "VT130F0319", "EN-130-60918", 2026],
];

type C = [string, string, string, string, string, number, string, string | null, string | null, string, string];
// name, phone, village, district, state, land acres, crops, gstin, email, farmer_type, preferred machinery
const CUSTOMERS: C[] = [
  ["Murugesan P", "9894010001", "Thondamuthur", "Coimbatore", "Tamil Nadu", 8, "Coconut, banana", null, null, "small_farmer", "Power tiller"],
  ["Selvaraj K", "9894010002", "Kangeyam", "Tiruppur", "Tamil Nadu", 12.5, "Groundnut, sorghum", null, null, "large_farmer", "Tractor 45-50 HP"],
  ["Palanisamy R", "9894010003", "Perundurai", "Erode", "Tamil Nadu", 6, "Turmeric, sugarcane", null, null, "small_farmer", "Rotavator"],
  ["Kalyani S", "9894010004", "Gobichettipalayam", "Erode", "Tamil Nadu", 4.5, "Paddy, banana", null, null, "small_farmer", "Power tiller"],
  ["Annamalai V", "9894010005", "Attur", "Salem", "Tamil Nadu", 15, "Tapioca, maize", null, "annamalai.v@example.in", "large_farmer", "Tractor 45-50 HP"],
  ["Govindarajan T", "9894010006", "Thiruvaiyaru", "Thanjavur", "Tamil Nadu", 20, "Paddy", null, null, "large_farmer", "Harvesting equipment"],
  ["Rajendran M", "9894010007", "Papanasam", "Thanjavur", "Tamil Nadu", 9, "Paddy, black gram", null, null, "small_farmer", "Rotavator"],
  ["Subramani N", "9894010008", "Sirkazhi", "Mayiladuthurai", "Tamil Nadu", 11, "Paddy, pulses", null, null, "large_farmer", "Tractor 45-50 HP"],
  ["Chinnasamy D", "9894010009", "Tindivanam", "Villupuram", "Tamil Nadu", 7.5, "Groundnut, paddy", null, null, "small_farmer", "Cultivator"],
  ["Venkatesan A", "9894010010", "Polur", "Tiruvannamalai", "Tamil Nadu", 14, "Sugarcane, paddy", null, null, "large_farmer", "Tractor 45-50 HP"],
  ["Muthu Pandian L", "9894010011", "Usilampatti", "Madurai", "Tamil Nadu", 10, "Cotton, millets", null, null, "large_farmer", "Seeder"],
  ["Esakkiammal C", "9894010012", "Sankarankovil", "Tenkasi", "Tamil Nadu", 5, "Cotton, chillies", null, null, "small_farmer", "Sprayer"],
  ["Sivakumar B", "9894010013", "Srivilliputhur", "Virudhunagar", "Tamil Nadu", 18, "Paddy, cotton", null, null, "contractor", "Tractor with trailer"],
  ["Thangavel Agro Farms", "9894010014", "Hosur", "Krishnagiri", "Tamil Nadu", 40, "Rose, vegetables", "33AAHFT9087Q1ZB", "office@thangavelagro.example", "agri_business", "Tractor 45-50 HP"],
  ["Basavaraj H", "9894010015", "Chamarajanagar", "Chamarajanagar", "Karnataka", 16, "Ragi, sunflower", null, null, "large_farmer", "Tractor 45-50 HP"],
];

export async function seed(db: DB): Promise<void> {
  for (const [name, kind] of CATEGORIES) run(db, "INSERT INTO categories(name, kind) VALUES(?,?)", name, kind);
  const catId = (name: string) => get<{ id: number }>(db, "SELECT id FROM categories WHERE name = ?", name)!.id;

  const supplierIds: number[] = [];
  for (const [name, gstin, phone, state] of SUPPLIERS) {
    supplierIds.push(run(db, "INSERT INTO suppliers(name, gstin, phone, state) VALUES(?,?,?,?)", name, gstin, phone, state).lastInsertRowid);
  }

  for (const x of PRODUCTS) {
    const supplierId = supplierIds[x.supplier];
    const productId = run(
      db,
      `INSERT INTO products(sku, name, category_id, brand, model, hp, base_price, gst_rate, hsn, serialized, stock_qty, reorder_level,
         purchase_price, warranty_months, supplier_id, capacity, lead_time_days, safety_stock)
       VALUES(?,?,?,?,?,?,?,?,?,?,0,?,?,?,?,?,?,?)`,
      x.sku, x.name, catId(x.cat), x.brand, x.model, x.hp, rs(x.price), x.gst, x.hsn, x.serialized, x.reorder,
      Math.round((rs(x.price) * x.costPct) / 100), x.warranty, supplierId, x.capacity, x.lead, x.safety,
    ).lastInsertRowid;
    run(db, "INSERT INTO supplier_products(supplier_id, product_id) VALUES(?,?)", supplierId, productId);
    if (x.openQty > 0) moveStock(db, { productId, qtyDelta: x.openQty, type: "opening", refType: "seed" });
  }

  for (const [sku, chassis, engine, year] of UNITS) {
    const pr = get<{ id: number; purchase_price: number }>(db, "SELECT id, purchase_price FROM products WHERE sku = ?", sku)!;
    run(
      db,
      "INSERT INTO machine_units(product_id, serial_no, chassis_no, engine_no, mfg_year, status, cost) VALUES(?,?,?,?,?,'in_stock',?)",
      pr.id, `SN-${chassis}`, chassis, engine, year, pr.purchase_price,
    );
    moveStock(db, { productId: pr.id, qtyDelta: 1, type: "opening", refType: "seed" });
  }
  run(db, "UPDATE products SET opening_stock = stock_qty");

  for (const [name, phone, village, district, state, acres, crops, gstin, email, type, pref] of CUSTOMERS) {
    run(
      db,
      `INSERT INTO customers(name, phone, village, district, state, gstin, land_acres, crops, email, farmer_type, preferred_machinery)
       VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
      name, phone, village, district, state, gstin, acres, crops, email, type, pref,
    );
  }
}
