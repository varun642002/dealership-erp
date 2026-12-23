import { get, run, type DB } from "@/lib/db";
import { addDays, todayISO } from "@/lib/dates";
import { nextNumber } from "@/lib/numbering";
import { refreshPoPayments } from "@/lib/procurement";

const rs = (rupees: number) => rupees * 100;

/** Date `monthsAgo` months before the current month on (clamped) day `day`, never in the future. */
function dateFor(monthsAgo: number, day: number): string {
  const today = todayISO();
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7)) - 1;
  const first = new Date(Date.UTC(y, m - monthsAgo, 1));
  const dim = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const d = `${first.getUTCFullYear()}-${String(first.getUTCMonth() + 1).padStart(2, "0")}-${String(Math.min(day, dim)).padStart(2, "0")}`;
  return d > today ? today : d;
}

/** Small deterministic pseudo-random so the demo data is stable between resets. */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

type Expense = [monthsAgo: number, day: number, category: string, rupees: number, mode: "cash" | "upi" | "bank" | "cheque", note: string];

const MARKETING_NOTES: Record<number, string> = {
  21: "Pongal offer banners and local newspaper ads",
  15: "Tamil New Year exchange mela",
  9: "Aadi Perukku field demo day",
  3: "Diwali season hoardings and SMS campaign",
};

function buildExpenses(): Expense[] {
  const rand = rng(2026);
  const out: Expense[] = [];
  for (let m = 23; m >= 0; m--) {
    const growth = 1 + (23 - m) * 0.006;
    out.push([m, 1, "Salaries", Math.round((172000 * growth) / 100) * 100, "bank", "Staff salaries for the previous month"]);
    if (m % 3 === 2) out.push([m, 5, "Rent", m < 12 ? 48000 : 42000, "bank", "Showroom and workshop rent (quarter)"]);
    if (m % 4 === 1) out.push([m, 12, "Electricity", Math.round((11000 + rand() * 9000) / 10) * 10, "upi", "Electricity bill (showroom and workshop)"]);
    if (m % 6 === 4) out.push([m, 18, "Transport", Math.round((6000 + rand() * 18000) / 100) * 100, "cash", "Freight and unloading for inbound machinery"]);
    if (m === 21 || m === 15 || m === 9 || m === 3) {
      out.push([m, 20, "Marketing", Math.round((28000 + rand() * 40000) / 100) * 100, "upi", MARKETING_NOTES[m]]);
    }
  }
  return out;
}

type HistPo = {
  monthsAgo: number;
  day: number;
  lines: [sku: string, qty: number][];
  /** share of the billed amount already paid: 1 = fully, 0 = none */
  paid: number;
  status?: "received" | "ordered" | "draft" | "cancelled";
  source?: "manual" | "reorder_recommendation";
};

const HIST_POS: HistPo[] = [
  { monthsAgo: 22, day: 6, paid: 1, lines: [["SP-OIL-15W40", 30], ["SP-FIL-OIL", 40], ["SP-FIL-AIR", 30], ["SP-HYD-PIPE", 20]] },
  { monthsAgo: 19, day: 14, paid: 1, lines: [["IM-ROT-6", 6], ["IM-CUL-9", 10], ["IM-MBP-2", 5]] },
  { monthsAgo: 16, day: 9, paid: 1, lines: [["HV-RP-1800", 2], ["IM-SDR-9", 4], ["IM-SPR-400", 4], ["IM-TRL-2T", 2]] },
  { monthsAgo: 13, day: 22, paid: 1, lines: [["SP-OIL-15W40", 36], ["SP-FIL-OIL", 30], ["SP-FIL-AIR", 24]] },
  { monthsAgo: 10, day: 11, paid: 1, lines: [["IM-ROT-6", 4], ["IM-CUL-9", 8], ["IM-MBP-2", 4]] },
  { monthsAgo: 7, day: 3, paid: 1, lines: [["HV-RP-1800", 1], ["IM-SDR-9", 3], ["IM-SPR-400", 3]] },
  { monthsAgo: 4, day: 17, paid: 0.6, lines: [["SP-OIL-15W40", 24], ["SP-HYD-PIPE", 12], ["SP-FIL-AIR", 20]] },
  { monthsAgo: 2, day: 8, paid: 0, lines: [["IM-ROT-6", 4], ["IM-MBP-2", 4], ["IM-CUL-9", 6]] },
  { monthsAgo: 0, day: 3, paid: 0, status: "ordered", source: "reorder_recommendation", lines: [["TR-JD-5050", 2]] },
  { monthsAgo: 0, day: 5, paid: 0, status: "draft", lines: [["SP-CLU-PLT", 10], ["SP-HYD-PMP", 4]] },
  { monthsAgo: 5, day: 25, paid: 0, status: "cancelled", lines: [["SP-TYR-R28", 6]] },
];

export async function seed(db: DB): Promise<void> {
  const accountsUser = get<{ id: number }>(db, "SELECT id FROM users WHERE role = 'accounts' ORDER BY id LIMIT 1")?.id ?? null;

  for (const [monthsAgo, day, category, rupees, mode, note] of buildExpenses()) {
    run(
      db,
      "INSERT INTO expenses(date, category, amount, mode, note, user_id) VALUES(?,?,?,?,?,?)",
      dateFor(monthsAgo, day),
      category,
      rs(rupees),
      mode,
      note,
      accountsUser,
    );
  }

  for (const h of HIST_POS) {
    const first = get<{ supplier_id: number | null }>(db, "SELECT supplier_id FROM products WHERE sku = ?", h.lines[0][0]);
    if (!first?.supplier_id) continue;
    const date = dateFor(h.monthsAgo, h.day);
    const status = h.status ?? "received";
    const items = h.lines.flatMap(([sku, qty]) => {
      const p = get<{ id: number; purchase_price: number; lead_time_days: number; supplier_id: number | null }>(
        db,
        "SELECT id, purchase_price, lead_time_days, supplier_id FROM products WHERE sku = ?",
        sku,
      );
      return p && p.supplier_id === first.supplier_id ? [{ id: p.id, qty, cost: p.purchase_price, lead: p.lead_time_days }] : [];
    });
    if (!items.length) continue;
    const total = items.reduce((s, i) => s + i.qty * i.cost, 0);
    const lead = Math.max(...items.map((i) => i.lead));
    const poId = run(
      db,
      "INSERT INTO purchase_orders(no, supplier_id, date, status, total, paid, expected_date, source) VALUES(?,?,?,?,?,0,?,?)",
      nextNumber(db, "PO", Number(date.slice(0, 4))),
      first.supplier_id,
      date,
      status,
      total,
      addDays(date, lead),
      h.source ?? "manual",
    ).lastInsertRowid;
    for (const i of items) run(db, "INSERT INTO purchase_items(po_id, product_id, qty, unit_cost) VALUES(?,?,?,?)", poId, i.id, i.qty, i.cost);

    if (status !== "received") continue;
    // Historical receipts are already reflected in the opening stock, so no stock movement is written here.
    const invDate = addDays(date, 3);
    run(
      db,
      "INSERT INTO purchase_invoices(po_id, supplier_invoice_no, date, amount, payment_status) VALUES(?,?,?,?,'unpaid')",
      poId,
      `SI/${date.slice(2, 4)}${date.slice(5, 7)}/${String(poId).padStart(4, "0")}`,
      invDate,
      total,
    );
    const payTotal = Math.round(total * h.paid);
    if (payTotal > 0) {
      const instalments = h.paid === 1 && total > rs(100000) ? 2 : 1;
      let left = payTotal;
      for (let k = 0; k < instalments; k++) {
        const amount = k === instalments - 1 ? left : Math.round(payTotal / instalments);
        left -= amount;
        const payDate = addDays(invDate, 12 + k * 20);
        run(
          db,
          "INSERT INTO supplier_payments(po_id, amount, mode, date) VALUES(?,?,?,?)",
          poId,
          amount,
          k % 2 === 0 ? "bank" : "cheque",
          payDate > todayISO() ? todayISO() : payDate,
        );
      }
    }
    refreshPoPayments(db, poId);
  }
}
