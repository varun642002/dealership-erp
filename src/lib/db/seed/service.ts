import { all, get, run, type DB } from "@/lib/db";
import { nextNumber } from "@/lib/numbering";
import type { JobStatus, JobType } from "@/lib/service/constants";

// Must be synchronous work on db (no real I/O awaits): the whole seed runs inside one transaction.
// ~30 job cards over the last 12 months. Sold machines / warranties from the sales seed are used when present,
// otherwise jobs fall back to a free-text model.

const DAY = 86_400_000;
const HOUR = 3_600_000;

const PHONES = [
  "9894010001", "9894010002", "9894010003", "9894010004", "9894010005", "9894010006", "9894010007", "9894010008",
  "9894010009", "9894010010", "9894010011", "9894010012", "9894010013", "9894010014", "9894010015",
];

const PART_SKUS = ["SP-OIL-15W40", "SP-FIL-OIL", "SP-FIL-AIR", "SP-CLU-PLT", "SP-HYD-PIPE", "SP-HYD-PMP", "SP-TYR-R28"];

const FREE_TEXT_MODELS = [
  "Mahindra 575 DI",
  "Swaraj 744 FE",
  "Massey Ferguson 241 DI",
  "Eicher 380",
  "Sonalika DI 750 III",
  "VST Shakti MT 130 Power Tiller",
  "John Deere 5045 D",
  "Kubota MU4501",
];

const COMPLAINTS: [string, string][] = [
  ["Engine oil leakage near sump, oil level dropping", "Oil seal worn at sump joint. Cleaned, checked gasket, topped up oil."],
  ["Clutch slipping when towing loaded trailer", "Clutch plate lining worn, pedal free play out of limit."],
  ["Hydraulic lift is slow and does not hold the implement", "Lift pipe seeping and pump pressure low."],
  ["Periodic service due: oil and filters change", "Routine service. Oil, oil filter and air filter condition checked."],
  ["Starting trouble in the morning, black smoke", "Air filter choked, fuel line air lock suspected."],
  ["Rear tyre punctured and sidewall damaged", "Rear tyre sidewall cut, not repairable."],
  ["Steering heavy and noise from front axle", "Front axle bush dry, greasing and tie rod check required."],
  ["Overheating after one hour of rotavator work", "Radiator fins clogged, coolant level low, fan belt loose."],
  ["Brake pedal low, tractor pulls to one side", "Brake linings worn, adjustment required."],
  ["PTO not engaging properly", "PTO clutch linkage out of adjustment."],
  ["Battery not charging, dashboard warning light on", "Alternator belt slipping, terminals corroded."],
  ["First free service after delivery", "Initial free service checks completed as per schedule."],
];

type Plan = { status: JobStatus; daysAgo: number };

function plan(): Plan[] {
  const out: Plan[] = [];
  for (let i = 0; i < 13; i++) out.push({ status: "delivered", daysAgo: 350 - i * 24 });
  for (const d of [45, 38, 31, 26, 20]) out.push({ status: "completed", daysAgo: d });
  for (const d of [18, 14, 11, 9]) out.push({ status: "in_progress", daysAgo: d });
  for (const d of [16, 12, 7]) out.push({ status: "waiting_parts", daysAgo: d });
  for (const d of [6, 4, 3]) out.push({ status: "inspection", daysAgo: d });
  for (const d of [1, 0]) out.push({ status: "received", daysAgo: d });
  return out;
}

type UnitInfo = { unit_id: number; customer_id: number; product_name: string; chassis_no: string; sold: string };

export async function seed(db: DB): Promise<void> {
  const tech = get<{ id: number; name: string }>(db, "SELECT id, name FROM users WHERE email = 'service@demo.in'");
  if (!tech) return;

  const customerIds = PHONES.map((ph) => get<{ id: number }>(db, "SELECT id FROM customers WHERE phone = ?", ph)?.id).filter(
    (v): v is number => typeof v === "number",
  );
  if (customerIds.length === 0) return;

  const partIds = new Map<string, { id: number; price: number }>();
  for (const sku of PART_SKUS) {
    const p = get<{ id: number; base_price: number }>(db, "SELECT id, base_price FROM products WHERE sku = ?", sku);
    if (p) partIds.set(sku, { id: p.id, price: p.base_price });
  }
  const partSkus = [...partIds.keys()];

  const units = all<UnitInfo>(
    db,
    `SELECT mu.id AS unit_id, i.customer_id, p.name AS product_name, mu.chassis_no, MIN(COALESCE(i.delivery_date, i.date)) AS sold
       FROM invoice_items ii
       JOIN invoices i ON i.id = ii.invoice_id AND i.status <> 'cancelled'
       JOIN machine_units mu ON mu.id = ii.machine_unit_id
       JOIN products p ON p.id = mu.product_id
      GROUP BY mu.id ORDER BY mu.id`,
  );
  const warrantyOf = (unitId: number) =>
    get<{ start: string; end: string }>(db, "SELECT start, end FROM warranties WHERE machine_unit_id = ? ORDER BY end DESC LIMIT 1", unitId);

  let rnd = 20260417;
  const rand = (n: number) => {
    rnd = (rnd * 1103515245 + 12345) & 0x7fffffff;
    return rnd % n;
  };

  const now = Date.now();
  const cap = (ms: number) => new Date(Math.min(ms, now - 60_000)).toISOString();
  const openUnits = new Set<number>();
  const labourChoices = [50000, 80000, 120000, 150000, 250000, 400000];

  const audit = (userId: number, userName: string, action: string, jobId: number, detail: unknown, at: string) =>
    run(
      db,
      "INSERT INTO audit_log(user_id, user_name, action, entity, entity_id, detail, at) VALUES(?,?,?,?,?,?,?)",
      userId,
      userName,
      action,
      "service_job",
      String(jobId),
      JSON.stringify(detail),
      at,
    );

  plan().forEach(({ status, daysAgo }, i) => {
    const openedMs = now - daysAgo * DAY - (8 + (i % 6)) * HOUR;
    const openedAt = new Date(Math.min(openedMs, now - 60_000)).toISOString();
    const openedDate = openedAt.slice(0, 10);
    const isOpen = status !== "completed" && status !== "delivered";

    // Pick a type, then a machine/customer that fits it.
    let type: JobType = "paid";
    if (i % 4 === 1) type = "warranty";
    else if (i % 7 === 3) type = "free_service";

    const eligible = units.filter((u) => u.sold <= openedDate && !(isOpen && openUnits.has(u.unit_id)));
    let unit: UnitInfo | undefined;
    if (type === "warranty") {
      unit = eligible.find((u) => {
        const w = warrantyOf(u.unit_id);
        return !!w && w.start <= openedDate && w.end >= openedDate;
      });
      if (!unit) type = "free_service";
    }
    if (!unit && eligible.length > 0 && i % 3 !== 2) unit = eligible[(i + rand(eligible.length)) % eligible.length];
    if (unit && isOpen) openUnits.add(unit.unit_id);

    const customerId = unit ? unit.customer_id : customerIds[(i * 4 + 1) % customerIds.length];
    const model = FREE_TEXT_MODELS[(i + 2) % FREE_TEXT_MODELS.length];
    const registration = unit
      ? i % 2 === 0
        ? `TN ${30 + (i % 20)} ${String.fromCharCode(65 + (i % 26))}${String.fromCharCode(65 + ((i * 3) % 26))} ${1000 + ((i * 731) % 8999)}`
        : null
      : `${model} | TN ${30 + (i % 20)} ${String.fromCharCode(65 + (i % 26))}${String.fromCharCode(65 + ((i * 5) % 26))} ${1000 + ((i * 577) % 8999)}`;

    const [complaint, inspectionText] = type === "free_service" ? COMPLAINTS[11] : COMPLAINTS[i % 11];
    const labour = type === "paid" ? labourChoices[rand(labourChoices.length)] : 0;
    const inspection = status === "received" ? null : inspectionText;

    // Status path with timestamps.
    const path: JobStatus[] = ["received", "inspection"];
    if (status !== "received" && status !== "inspection") {
      path.push("in_progress");
      if (status === "waiting_parts") {
        path.push("waiting_parts");
      } else {
        if (i % 3 === 0) path.push("waiting_parts", "in_progress");
        if (status === "completed" || status === "delivered") path.push("completed");
        if (status === "delivered") path.push("delivered");
      }
    }
    const upto = path.lastIndexOf(status);
    const steps = path.slice(0, upto + 1);
    const offsets: Record<string, number> = { inspection: 2 * HOUR, in_progress: DAY, waiting_parts: 2 * DAY, completed: 2 * DAY, delivered: DAY };

    const jobNo = nextNumber(db, "JC", new Date(openedAt).getFullYear());
    const jobId = run(
      db,
      `INSERT INTO service_jobs(job_no, customer_id, machine_unit_id, complaint, type, status, registration_no, inspection_details,
         technician_id, labour, total, opened_at)
       VALUES(?,?,?,?,?,'received',?,?,?,?,0,?)`,
      jobNo,
      customerId,
      unit ? unit.unit_id : null,
      complaint,
      type,
      registration,
      inspection,
      tech.id,
      labour,
      openedAt,
    ).lastInsertRowid;
    audit(tech.id, tech.name, "service.create", jobId, { jobNo, customerId, machineUnitId: unit?.unit_id ?? null, type, technicianId: tech.id }, openedAt);

    let at = new Date(openedAt).getTime();
    let completedAt: string | null = null;
    let deliveredAt: string | null = null;
    for (let s = 1; s < steps.length; s++) {
      at += offsets[steps[s]] ?? HOUR;
      const stamp = cap(at);
      audit(tech.id, tech.name, "service.status", jobId, { jobNo, from: steps[s - 1], to: steps[s] }, stamp);
      if (steps[s] === "completed") completedAt = stamp;
      if (steps[s] === "delivered") deliveredAt = stamp;
    }

    // Parts (only once work has started), deducted from stock only if the balance stays non-negative.
    let partsTotal = 0;
    if (status !== "received" && status !== "inspection" && partSkus.length > 0) {
      const lines = i % 4 === 0 ? 1 : 1 + rand(3);
      for (let k = 0; k < lines; k++) {
        const sku = partSkus[(i + k * 2 + rand(3)) % partSkus.length];
        const part = partIds.get(sku)!;
        const qty = sku === "SP-FIL-OIL" || sku === "SP-FIL-AIR" || sku === "SP-OIL-15W40" ? 1 + rand(2) : 1;
        const stock = get<{ stock_qty: number }>(db, "SELECT stock_qty FROM products WHERE id = ?", part.id)!.stock_qty;
        if (stock - qty < 0) continue;
        const price = type === "warranty" ? 0 : part.price;
        run(db, "INSERT INTO service_parts(job_id, product_id, qty, price) VALUES(?,?,?,?)", jobId, part.id, qty, price);
        run(db, "UPDATE products SET stock_qty = stock_qty - ? WHERE id = ?", qty, part.id);
        run(
          db,
          "INSERT INTO stock_movements(product_id, qty_delta, type, ref_type, ref_id, user_id, at) VALUES(?,?,?,?,?,?,?)",
          part.id,
          -qty,
          "service_use",
          "service_job",
          jobId,
          tech.id,
          cap(new Date(openedAt).getTime() + DAY),
        );
        partsTotal += qty * price;
      }
    }

    run(
      db,
      "UPDATE service_jobs SET status = ?, total = ?, completed_at = ?, delivered_at = ? WHERE id = ?",
      status,
      labour + partsTotal,
      completedAt,
      deliveredAt,
      jobId,
    );
  });
}
