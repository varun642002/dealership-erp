import type { DB } from "@/lib/db";

// Demo CRM data: enquiries across the pipeline and follow-ups (overdue / today / upcoming / done) relative to the run date.
// Customers are looked up by phone, products by sku, the owner by email; rows with a missing master record are skipped.
// Plain db.prepare only (no alias runtime imports) so this file can also be exercised by node:test.

type E = [phone: string, sku: string | null, source: string, status: string, budgetRupees: number | null, daysAgo: number, note: string];

const ENQUIRIES: E[] = [
  ["9894010001", "PT-VST-130", "walk-in", "won", 168000, 60, "Wants a power tiller for coconut garden inter-cultivation. Paid in full on delivery."],
  ["9894010002", "TR-MH-575", "referral", "quoted", 735000, 12, "Referred by Annamalai. Needs 45-50 HP for groundnut and sorghum. Asked about finance."],
  ["9894010003", "IM-ROT-6", "phone", "contacted", 108000, 9, "Turmeric farmer, has an old tractor. Comparing 6 ft rotavators."],
  ["9894010004", "PT-VST-130", "walk-in", "new", 165000, 2, "Paddy and banana, small plot. Wants a demo."],
  ["9894010005", "TR-SW-744", "exhibition", "quoted", 780000, 18, "Met at the Salem agri expo. Interested in Swaraj 744 FE with rotavator."],
  ["9894010006", "HV-RP-1800", "referral", "contacted", 290000, 14, "20 acres of paddy, harvest in February. Needs a reaper before the season."],
  ["9894010007", "IM-ROT-6", "phone", "won", 105000, 40, "Bought 6 ft rotavator, delivered to Papanasam."],
  ["9894010008", "TR-JD-5050", "walk-in", "new", 900000, 3, "Wants John Deere 5050 D. Will decide after seeing the warranty terms."],
  ["9894010009", "IM-CUL-9", "social", "lost", 25000, 33, "Found a cheaper local cultivator. Lost on price."],
  ["9894010010", "TR-SN-745", "exhibition", "contacted", 760000, 11, "Sugarcane grower. Comparing Sonalika and Mahindra."],
  ["9894010011", "IM-SDR-9", "phone", "quoted", 56000, 7, "Cotton and millets. Needs a 9 row seed drill before sowing."],
  ["9894010012", "IM-SPR-400", "walk-in", "won", 38000, 28, "Bought boom sprayer for cotton."],
  ["9894010013", "IM-TRL-2T", "referral", "contacted", 118000, 6, "Contractor, needs a tipping trailer for his tractor."],
  ["9894010014", "TR-KB-MU4501", "exhibition", "quoted", 925000, 20, "Agri business. Wants GST invoice and 2 units if the price works."],
  ["9894010015", "TR-SW-744", "walk-in", "new", 790000, 1, "Large farmer from Karnataka border, asked about inter-state delivery."],
  ["9894010001", "IM-MBP-2", "phone", "contacted", 42000, 5, "Wants an MB plough to go with the power tiller."],
  ["9894010002", "IM-TRL-2T", "walk-in", "new", 120000, 4, "Needs a trailer to carry groundnut to the market."],
  ["9894010004", "IM-ROT-6", "social", "lost", 100000, 45, "Postponed purchase to next year."],
  ["9894010005", "SP-HYD-PMP", "phone", "won", 14500, 15, "Hydraulic pump replacement, ordered and fitted."],
  ["9894010006", "TR-MH-575", "referral", "lost", 720000, 52, "Bought from another dealer with a lower price."],
  ["9894010008", "IM-SDR-9", "walk-in", "contacted", 54000, 8, "Paddy and pulses. Asked for a demo of the seed drill."],
  ["9894010010", "IM-ROT-6", "phone", "quoted", 108000, 10, "Quotation shared on WhatsApp. Waiting for confirmation."],
  ["9894010013", "TR-MH-575", "exhibition", "new", 730000, 2, "Wants to upgrade his tractor, has an old one to exchange."],
  ["9894010011", "IM-CUL-9", "social", "new", 28000, 0, "Messaged on Facebook asking for cultivator price."],
  ["9894010003", "PT-VST-130", "referral", "quoted", 170000, 13, "Quoted a VST power tiller for the turmeric field."],
];

type F = [enquiryIndex: number, dayOffset: number, note: string, done: 0 | 1];

const FOLLOWUPS: F[] = [
  // overdue
  [2, -3, "Call about rotavator price and delivery", 0],
  [5, -5, "Visit the field to check reaper suitability", 0],
  [9, -1, "Follow up on the tractor comparison", 0],
  [12, -2, "Confirm trailer size requirement", 0],
  [1, -6, "Ask about finance approval status", 0],
  [10, -2, "Check whether the quotation was received", 0],
  // due today
  [3, 0, "First call: confirm power tiller model and demo date", 0],
  [7, 0, "Schedule a test drive", 0],
  [13, 0, "Call about exchange value of the old tractor", 0],
  [21, 0, "Ask for a decision on the rotavator quotation", 0],
  // upcoming
  [14, 1, "Discuss inter-state delivery charges", 0],
  [4, 2, "Send the revised quotation with rotavator", 0],
  [22, 3, "Inspect the old tractor for exchange", 0],
  [24, 4, "Follow up on the power tiller quotation", 0],
  [16, 5, "Call about trailer variants", 0],
  [23, 6, "Reply to the Facebook enquiry with price list", 0],
  [15, 7, "Plough demo at the customer's farm", 0],
  // completed
  [1, -9, "Sent quotation on WhatsApp", 1],
  [4, -14, "Called after the expo and shared brochure", 1],
  [11, -20, "Delivery confirmation call", 1],
];

function isoDate(daysFromToday: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromToday);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export async function seed(db: DB): Promise<void> {
  const existing = db.prepare("SELECT COUNT(*) AS n FROM enquiries").get() as { n: number };
  if (existing.n > 0) return;

  const owner = db.prepare("SELECT id FROM users WHERE email = ?").get("sales@demo.in") as { id: number } | undefined;
  const findCustomer = db.prepare("SELECT id FROM customers WHERE phone = ?");
  const findProduct = db.prepare("SELECT id FROM products WHERE sku = ?");
  const insertEnquiry = db.prepare(
    "INSERT INTO enquiries(customer_id, product_id, source, status, budget, assigned_to, notes, created_at) VALUES(?,?,?,?,?,?,?,?)",
  );
  const insertFollowup = db.prepare("INSERT INTO followups(enquiry_id, due_date, note, done, user_id) VALUES(?,?,?,?,?)");

  const ids: (number | null)[] = [];
  for (const [phone, sku, source, status, budget, daysAgo, note] of ENQUIRIES) {
    const customer = findCustomer.get(phone) as { id: number } | undefined;
    if (!customer) {
      ids.push(null);
      continue;
    }
    const product = sku ? (findProduct.get(sku) as { id: number } | undefined) : undefined;
    const created = `${isoDate(-daysAgo)}T${String(9 + (daysAgo % 8)).padStart(2, "0")}:30:00.000Z`;
    const r = insertEnquiry.run(
      Number(customer.id), product ? Number(product.id) : null, source, status, budget === null ? null : budget * 100,
      owner ? Number(owner.id) : null, note, created,
    );
    ids.push(Number(r.lastInsertRowid));
  }

  for (const [index, offset, note, done] of FOLLOWUPS) {
    const enquiryId = ids[index];
    if (enquiryId === null || enquiryId === undefined) continue;
    insertFollowup.run(enquiryId, isoDate(offset), note, done, owner ? Number(owner.id) : null);
  }
}
