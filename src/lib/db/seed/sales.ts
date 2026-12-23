import { all, get, type DB } from "@/lib/db";
import { computeInvoice } from "@/lib/gst";
import { getDealerState } from "@/lib/settings";

/** Months of generated sales history, inclusive. The last month is partial (up to AS_OF). */
export const HISTORY_START = "2024-01";
export const HISTORY_END = "2026-12";

/** Fixed "today" for the history so every fresh database is identical. */
const AS_OF = "2026-12-22";
const START_YEAR = 2024;
const MONTHS = 36;
const GROWTH = 1.08;
const RNG_SEED = 20240101;

// ---- deterministic PRNG --------------------------------------------------
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- dates (UTC only, no clock or timezone dependence) ----------------------
const pad = (n: number) => String(n).padStart(2, "0");
const toDate = (s: string) => new Date(`${s}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
function addDays(s: string, n: number): string {
  const d = toDate(s);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
}
function addMonths(s: string, n: number): string {
  const d = toDate(s);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  const dim = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, dim));
  return iso(d);
}
const daysBetween = (a: string, b: string) => Math.round((toDate(b).getTime() - toDate(a).getTime()) / 86400000);
const daysInMonth = (year: number, month0: number) => new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();

// ---- seasonality ------------------------------------------------------------
type Curve = number[]; // Jan..Dec multipliers
const TRACTOR: Curve = [1.3, 1.1, 1.0, 0.8, 1.0, 2.0, 2.8, 2.7, 2.1, 1.0, 0.8, 1.2];
const TILLER: Curve = [0.8, 0.7, 0.8, 0.9, 1.2, 2.0, 2.3, 2.0, 1.0, 1.1, 1.9, 1.0];
const PRESOW: Curve = [0.6, 0.8, 1.6, 2.0, 2.0, 1.6, 0.7, 0.6, 1.5, 2.0, 1.6, 0.8];
const SEEDER: Curve = [0.5, 0.5, 0.7, 0.8, 1.3, 2.2, 2.0, 0.8, 1.0, 2.0, 2.0, 0.8];
const SPRAYER: Curve = [0.5, 0.5, 0.6, 0.7, 0.8, 1.2, 2.0, 2.4, 2.2, 1.8, 0.8, 0.5];
const HARVEST: Curve = [0.8, 1.8, 2.4, 2.0, 0.6, 0.3, 0.3, 0.4, 0.8, 2.0, 2.4, 1.8];
const OTHER: Curve = TRACTOR.map((v) => (1 + v) / 2);
const PARTS: Curve = [0.9, 0.9, 1.2, 1.3, 1.3, 1.1, 0.9, 0.9, 1.2, 1.3, 1.1, 0.9];

type CatCfg = { name: string; base: number; curve: Curve; noise: number };
const MACHINE_CATS: CatCfg[] = [
  { name: "Tractors", base: 4.2, curve: TRACTOR, noise: 0.12 },
  { name: "Power tillers", base: 2.2, curve: TILLER, noise: 0.15 },
  { name: "Harvesting equipment", base: 1.0, curve: HARVEST, noise: 0.15 },
  { name: "Rotavators", base: 2.6, curve: PRESOW, noise: 0.15 },
  { name: "Cultivators", base: 2.6, curve: PRESOW, noise: 0.15 },
  { name: "Ploughs", base: 1.8, curve: PRESOW, noise: 0.15 },
  { name: "Seeders", base: 1.6, curve: SEEDER, noise: 0.15 },
  { name: "Sprayers", base: 2.0, curve: SPRAYER, noise: 0.15 },
  { name: "Other implements", base: 1.5, curve: OTHER, noise: 0.15 },
];
const PARTS_CAT = "Spare parts & accessories";
const PARTS_BASE = 7;
const BUNDLE_CATS = ["Rotavators", "Cultivators", "Ploughs", "Other implements"];

// spare part popularity weight and per-line quantity range
const PART_MIX: Record<string, { w: number; qty: [number, number] }> = {
  "SP-OIL-15W40": { w: 3, qty: [1, 6] },
  "SP-FIL-OIL": { w: 3, qty: [1, 5] },
  "SP-FIL-AIR": { w: 2.5, qty: [1, 5] },
  "SP-CLU-PLT": { w: 1, qty: [1, 2] },
  "SP-HYD-PIPE": { w: 1.5, qty: [1, 4] },
  "SP-HYD-PMP": { w: 0.3, qty: [1, 1] },
  "SP-TYR-R28": { w: 0.6, qty: [1, 2] },
};

const FINANCE_PROVIDERS = ["SBI", "Indian Bank", "Cholamandalam", "Mahindra Finance"];
const SUBSIDY_SCHEMES = ["SMAM", "TN Agri Engineering"];
const PAY_MODES = ["cash", "upi", "bank", "cheque"] as const;
type PayMode = (typeof PAY_MODES)[number] | "finance";

type Prod = {
  id: number; sku: string; name: string; hsn: string | null; base_price: number; gst_rate: number;
  serialized: number; purchase_price: number; warranty_months: number; cat: string;
};
type Cust = { id: number; state: string | null; district: string | null; farmer_type: string | null };
type Line = { prod: Prod; qty: number; rate: number };
type Spec = { seq: number; date: string; cust: Cust; lines: Line[]; machinery: boolean };
type Pay = { amount: number; mode: PayMode; date: string; ref: string | null };

export async function seed(db: DB): Promise<void> {
  const rnd = mulberry32(RNG_SEED);
  const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
  const chance = (p: number) => rnd() < p;
  const normal = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  const poisson = (mu: number) => {
    if (mu <= 0) return 0;
    if (mu > 30) return Math.max(0, Math.round(mu + Math.sqrt(mu) * normal()));
    const l = Math.exp(-mu);
    let k = 0;
    let p = 1;
    do {
      k++;
      p *= rnd();
    } while (p > l);
    return k - 1;
  };
  const weighted = <T>(items: T[], w: (t: T) => number): T => {
    let total = 0;
    for (const it of items) total += w(it);
    let r = rnd() * total;
    for (const it of items) {
      r -= w(it);
      if (r < 0) return it;
    }
    return items[items.length - 1];
  };
  const round100 = (x: number) => Math.round(x / 100) * 100;
  const digits = (n: number) => String(int(10 ** (n - 1), 10 ** n - 1));

  const products = all<Prod>(
    db,
    `SELECT p.id, p.sku, p.name, p.hsn, p.base_price, p.gst_rate, p.serialized, p.purchase_price, p.warranty_months, c.name AS cat
     FROM products p JOIN categories c ON c.id = p.category_id WHERE p.active = 1 ORDER BY p.id`,
  );
  const byCat = (name: string) => products.filter((p) => p.cat === name);
  const customers = all<Cust>(db, "SELECT id, state, district, farmer_type FROM customers ORDER BY id");
  if (products.length === 0 || customers.length === 0) return;
  const salesUser = get<{ id: number }>(db, "SELECT id FROM users WHERE email = 'sales@demo.in'")?.id ?? null;
  const accountsUser = get<{ id: number }>(db, "SELECT id FROM users WHERE email = 'accounts@demo.in'")?.id ?? salesUser;
  const dealerState = getDealerState(db);

  const custWeight = (c: Cust, expensive: boolean) => {
    const t = c.farmer_type;
    if (expensive) return t === "large_farmer" || t === "agri_business" || t === "contractor" ? 2 : t === "institution" ? 1.5 : t === "small_farmer" ? 0.6 : 1;
    return t === "small_farmer" ? 1.3 : t === "large_farmer" ? 1 : 0.8;
  };
  const pickCust = (expensive: boolean) => weighted(customers, (c) => custWeight(c, expensive));
  const rateFor = (p: Prod, year: number) => round100(p.base_price * (1 - 0.03 * (START_YEAR + 2 - year)));

  // ---- 1. demand: one spec per sale event --------------------------------------
  const specs: Spec[] = [];
  let seq = 0;
  const addSpec = (date: string, cust: Cust, lines: Line[], machinery: boolean) => specs.push({ seq: seq++, date, cust, lines, machinery });

  for (let mi = 0; mi < MONTHS; mi++) {
    const year = START_YEAR + Math.floor(mi / 12);
    const month0 = mi % 12;
    const partial = mi === MONTHS - 1;
    const maxDay = partial ? 20 : daysInMonth(year, month0);
    const scale = Math.pow(GROWTH, mi / 12) * (partial ? 0.6 : 1);
    const dateIn = () => `${year}-${pad(month0 + 1)}-${pad(int(1, maxDay))}`;
    const noisy = (cfg: { noise: number }) => Math.max(0.3, 1 + cfg.noise * normal());

    for (const cfg of MACHINE_CATS) {
      const prods = byCat(cfg.name);
      if (prods.length === 0) continue;
      const events = poisson(cfg.base * cfg.curve[month0] * scale * noisy(cfg));
      for (let e = 0; e < events; e++) {
        const prod = weighted(prods, (p) => Math.pow(p.base_price, -0.7));
        const qty = prod.serialized ? 1 : chance(0.1) ? 2 : 1;
        const lines: Line[] = [{ prod, qty, rate: rateFor(prod, year) }];
        if (cfg.name === "Tractors" && chance(0.12)) {
          const imp = weighted(byCat(weighted(BUNDLE_CATS, () => 1)), (p) => Math.pow(p.base_price, -0.7));
          if (imp) lines.push({ prod: imp, qty: 1, rate: rateFor(imp, year) });
        }
        addSpec(dateIn(), pickCust(prod.base_price > 500000_00), lines, true);
      }
    }

    const partProds = byCat(PARTS_CAT).filter((p) => PART_MIX[p.sku]);
    if (partProds.length > 0) {
      const events = poisson(PARTS_BASE * PARTS[month0] * scale * noisy({ noise: 0.08 }));
      for (let e = 0; e < events; e++) {
        const k = Math.min(partProds.length, int(1, 5));
        const pool = [...partProds];
        const lines: Line[] = [];
        for (let i = 0; i < k; i++) {
          const prod = weighted(pool, (p) => PART_MIX[p.sku].w);
          pool.splice(pool.indexOf(prod), 1);
          const [lo, hi] = PART_MIX[prod.sku].qty;
          lines.push({ prod, qty: int(lo, hi), rate: rateFor(prod, year) });
        }
        addSpec(dateIn(), pickCust(false), lines, false);
      }
    }
  }
  specs.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.seq - b.seq));

  // ---- 2. numbering (same format as nextNumber: INV-<year>-NNNN) ------------------
  const counters = new Map<number, number>();
  const nextNo = (year: number) => {
    if (!counters.has(year)) {
      const row = get<{ next_no: number }>(db, "SELECT next_no FROM sequences WHERE name = ?", `INV-${year}`);
      counters.set(year, row?.next_no ?? 1);
    }
    const n = counters.get(year)!;
    counters.set(year, n + 1);
    return `INV-${year}-${String(n).padStart(4, "0")}`;
  };

  // ---- 3. payments ----------------------------------------------------------------
  const modeRef = (mode: PayMode) =>
    mode === "upi" ? `UPI${digits(10)}` : mode === "bank" ? `NEFT${digits(10)}` : mode === "cheque" ? `CHQ${digits(6)}` : mode === "finance" ? `LN${digits(8)}` : null;
  const pickMode = (): PayMode => weighted([...PAY_MODES], (m) => (m === "cash" ? 3 : m === "upi" ? 3 : m === "bank" ? 2.5 : 1));
  const split = (total: number, n: number): number[] => {
    if (n <= 1) return [total];
    const w = Array.from({ length: n }, () => 0.5 + rnd());
    const sum = w.reduce((s, x) => s + x, 0);
    const out: number[] = [];
    let used = 0;
    for (let i = 0; i < n - 1; i++) {
      const a = Math.max(100, Math.floor((total * w[i]) / sum / 100) * 100);
      out.push(a);
      used += a;
    }
    out.push(total - used);
    return out;
  };

  const insInvoice = db.prepare(
    `INSERT INTO invoices(no, customer_id, date, is_igst, taxable, cgst, sgst, igst, total, paid, status, delivery_status, delivery_date,
       created_by, sale_type, finance_provider, loan_amount, subsidy_scheme, subsidy_amount, district)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  );
  const insItem = db.prepare(
    `INSERT INTO invoice_items(invoice_id, product_id, machine_unit_id, description, hsn, qty, rate, gst_rate, taxable, cgst, sgst, igst, total)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  );
  const insUnit = db.prepare(
    "INSERT INTO machine_units(product_id, serial_no, chassis_no, engine_no, mfg_year, status, cost) VALUES(?,?,?,?,?,'sold',?)",
  );
  const insWarranty = db.prepare("INSERT INTO warranties(machine_unit_id, invoice_id, start, end) VALUES(?,?,?,?)");
  const insPayment = db.prepare("INSERT INTO payments(invoice_id, customer_id, amount, mode, ref_no, date, received_by) VALUES(?,?,?,?,?,?,?)");
  const unitSeq = new Map<number, number>();

  for (const s of specs) {
    const year = Number(s.date.slice(0, 4));
    const calc = computeInvoice(
      s.lines.map((l) => ({ qty: l.qty, rate: l.rate, gstRate: l.prod.gst_rate })),
      s.cust.state,
      dealerState,
    );
    const total = calc.total;
    const age = daysBetween(s.date, AS_OF);

    // sale type, finance and subsidy
    const financeOk = s.machinery && total >= 25000_00;
    const r = rnd();
    const saleType: "cash" | "credit" | "finance" = s.machinery
      ? financeOk && r < 0.46 ? "finance" : r < 0.76 ? "cash" : "credit"
      : r < 0.6 ? "cash" : "credit";
    const subsidisable = s.lines.filter((l) => l.prod.cat === "Tractors" || l.prod.cat === "Power tillers");
    let subsidyScheme: string | null = null;
    let subsidy = 0;
    if (subsidisable.length > 0 && chance(0.18)) {
      subsidyScheme = SUBSIDY_SCHEMES[int(0, SUBSIDY_SCHEMES.length - 1)];
      const base = subsidisable.reduce((sum, l) => sum + calc.lines[s.lines.indexOf(l)].taxable, 0);
      subsidy = round100(base * (0.2 + rnd() * 0.2));
    }
    const custPart = total - subsidy;
    let provider: string | null = null;
    let loan = 0;
    if (saleType === "finance") {
      provider = FINANCE_PROVIDERS[int(0, FINANCE_PROVIDERS.length - 1)];
      loan = Math.min(round100(total * (0.6 + rnd() * 0.2)), custPart - round100(total * 0.05));
    }

    // payment plan (dates may fall in the future; trimmed below)
    const plan: Pay[] = [];
    const push = (amount: number, mode: PayMode, date: string) => {
      if (amount > 0) plan.push({ amount, mode, date, ref: modeRef(mode) });
    };
    if (saleType === "finance") {
      const down = custPart - loan;
      const parts = split(down, down > 200000_00 && chance(0.4) ? 2 : 1);
      parts.forEach((a, i) => push(a, pickMode(), addDays(s.date, i === 0 ? 0 : int(1, 4))));
      push(loan, "finance", addDays(s.date, int(5, 25)));
    } else if (saleType === "cash") {
      const n = !s.machinery ? 1 : weighted([1, 2, 3], (x) => (x === 1 ? 6 : x === 2 ? 3 : 1));
      split(custPart, n).forEach((a, i) => push(a, pickMode(), addDays(s.date, i === 0 ? 0 : int(1, 10))));
    } else if (custPart < 20000_00) {
      push(custPart, pickMode(), addDays(s.date, int(15, 60)));
    } else {
      const adv = round100(custPart * (0.2 + rnd() * 0.2));
      push(adv, pickMode(), s.date);
      const rest = custPart - adv;
      const n = rest > 100000_00 && chance(0.5) ? 2 : 1;
      const first = int(30, 75);
      split(rest, n).forEach((a, i) => push(a, pickMode(), addDays(s.date, first + i * int(20, 45))));
    }
    if (subsidy > 0) push(subsidy, "bank", addDays(s.date, int(30, 75)));
    plan.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

    let kept = plan.filter((p) => p.date <= AS_OF);
    if (age <= 150) {
      const pOpen = age <= 15 ? 0.5 : age <= 45 ? 0.4 : age <= 90 ? 0.3 : 0.1;
      if (rnd() < pOpen * (saleType === "cash" ? 0.4 : 1)) {
        const cut = saleType === "credit" && chance(0.5) ? 0 : int(0, Math.max(0, kept.length - 1));
        kept = kept.slice(0, Math.min(cut, kept.length));
      }
    }
    const paid = kept.reduce((sum, p) => sum + p.amount, 0);
    const status = paid >= total ? "paid" : paid > 0 ? "partial" : "unpaid";

    // delivery
    const lag = s.machinery ? int(1, 7) : int(0, 1);
    let deliveryStatus: "pending" | "scheduled" | "delivered" = "delivered";
    let deliveryDate: string | null = addDays(s.date, lag);
    if (age <= 12) {
      const d = rnd();
      if (deliveryDate > AS_OF || d < 0.35) {
        deliveryStatus = d < 0.35 ? "pending" : "scheduled";
        deliveryDate = deliveryStatus === "pending" ? null : addDays(AS_OF, int(1, 5));
      }
    }

    const invId = Number(
      insInvoice.run(
        nextNo(year), s.cust.id, s.date, calc.isIgst ? 1 : 0, calc.taxable, calc.cgst, calc.sgst, calc.igst, total, paid, status,
        deliveryStatus, deliveryDate, salesUser, saleType, provider, loan, subsidyScheme, subsidy, s.cust.district,
      ).lastInsertRowid,
    );

    s.lines.forEach((l, i) => {
      const t = calc.lines[i];
      let unitId: number | null = null;
      if (l.prod.serialized) {
        const n = (unitSeq.get(l.prod.id) ?? 0) + 1;
        unitSeq.set(l.prod.id, n);
        const code = l.prod.sku.replace(/-/g, "");
        const chassis = `${code}H${String(year).slice(2)}${String(n).padStart(4, "0")}`;
        const mfgYear = chance(0.2) ? year - 1 : year;
        const cost = round100(l.prod.purchase_price * (1 - 0.03 * (START_YEAR + 2 - year)));
        unitId = Number(insUnit.run(l.prod.id, `SN-${chassis}`, chassis, `EN-${code}-H${70000 + n}`, mfgYear, cost).lastInsertRowid);
        if (deliveryStatus === "delivered" && deliveryDate) {
          insWarranty.run(unitId, invId, deliveryDate, addMonths(deliveryDate, l.prod.warranty_months));
        }
      }
      insItem.run(invId, l.prod.id, unitId, l.prod.name, l.prod.hsn, l.qty, l.rate, l.prod.gst_rate, t.taxable, t.cgst, t.sgst, t.igst, t.total);
    });
    for (const p of kept) insPayment.run(invId, s.cust.id, p.amount, p.mode, p.ref, p.date, accountsUser);
  }

  for (const [year, next] of counters) {
    db.prepare(
      "INSERT INTO sequences(name, prefix, next_no) VALUES(?, 'INV', ?) ON CONFLICT(name) DO UPDATE SET next_no = excluded.next_no",
    ).run(`INV-${year}`, next);
  }
}
