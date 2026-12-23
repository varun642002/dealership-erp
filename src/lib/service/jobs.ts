import "server-only";
import { all, get, run, type DB } from "@/lib/db";
import type { AuditEntry } from "@/lib/audit";
import { localDateOf, todayISO } from "@/lib/dates";
import { UserError } from "@/lib/errors";
import { nextNumber } from "@/lib/numbering";
import { moveStock } from "@/lib/db/stock";
import { canTransition, isEditable, JOB_STATUSES, STATUS_LABELS, type JobStatus, type JobType } from "./constants";

/** What the lib needs from the action context. `audit` is ctx.audit from defineAction. */
export type ServiceCtx = {
  userId: number | null;
  audit: (entry: Omit<AuditEntry, "userId" | "userName">) => void;
};

export type JobRow = {
  id: number;
  job_no: string;
  customer_id: number;
  machine_unit_id: number | null;
  complaint: string;
  type: JobType;
  status: JobStatus;
  registration_no: string | null;
  inspection_details: string | null;
  technician_id: number | null;
  labour: number;
  total: number;
  opened_at: string;
  completed_at: string | null;
  delivered_at: string | null;
};

export type WarrantyRow = { id: number; machine_unit_id: number; invoice_id: number | null; start: string; end: string };

function loadJob(db: DB, id: number): JobRow {
  const job = get<JobRow>(db, "SELECT * FROM service_jobs WHERE id = ?", id);
  if (!job) throw new UserError("Job card not found.");
  return job;
}

function assertEditable(job: JobRow, what: string): void {
  if (!isEditable(job.status)) {
    throw new UserError(`${what} cannot be changed once the job is ${STATUS_LABELS[job.status].toLowerCase()}.`);
  }
}

/** Warranty covering the machine on `onDate` (end >= date), or undefined. */
export function findActiveWarranty(db: DB, machineUnitId: number | null | undefined, onDate: string = todayISO()): WarrantyRow | undefined {
  if (!machineUnitId) return undefined;
  return get<WarrantyRow>(
    db,
    "SELECT * FROM warranties WHERE machine_unit_id = ? AND end >= ? ORDER BY end DESC LIMIT 1",
    machineUnitId,
    onDate,
  );
}

/** Machine units currently owned by a customer: their non-cancelled invoice is the unit's latest sale and the unit was not returned to stock. */
export function unitsOfCustomer(db: DB, customerId: number) {
  return all<{
    id: number;
    chassis_no: string;
    serial_no: string | null;
    engine_no: string | null;
    product_name: string;
    invoice_date: string;
    warranty_end: string | null;
  }>(
    db,
    `SELECT mu.id, mu.chassis_no, mu.serial_no, mu.engine_no, p.name AS product_name, MAX(i.date) AS invoice_date,
            (SELECT MAX(w.end) FROM warranties w WHERE w.machine_unit_id = mu.id) AS warranty_end
       FROM invoice_items ii
       JOIN invoices i ON i.id = ii.invoice_id AND i.status <> 'cancelled'
       JOIN machine_units mu ON mu.id = ii.machine_unit_id
       JOIN products p ON p.id = mu.product_id
      WHERE i.customer_id = ?
        AND mu.status IN ('sold','in_service')
        AND NOT EXISTS (SELECT 1 FROM invoice_items lx JOIN invoices li ON li.id = lx.invoice_id
                         WHERE lx.machine_unit_id = ii.machine_unit_id AND lx.id > ii.id AND li.status <> 'cancelled')
      GROUP BY mu.id
      ORDER BY invoice_date DESC`,
    customerId,
  );
}

export function recalcTotal(db: DB, jobId: number): number {
  const job = loadJob(db, jobId);
  const parts = get<{ s: number }>(db, "SELECT COALESCE(SUM(qty * price), 0) AS s FROM service_parts WHERE job_id = ?", jobId)!.s;
  const total = job.labour + parts;
  run(db, "UPDATE service_jobs SET total = ? WHERE id = ?", total, jobId);
  return total;
}

function assertTechnician(db: DB, technicianId: number): void {
  const t = get<{ id: number }>(db, "SELECT id FROM users WHERE id = ? AND role = 'service' AND active = 1", technicianId);
  if (!t) throw new UserError("Select an active service technician.", { technicianId: "Not a service technician" });
}

export type CreateJobInput = {
  customerId: number;
  machineUnitId: number | null;
  /** free-text machine model, used only when no machine unit is selected */
  machineModel: string | null;
  /** registration number, or serial/chassis number for a machine not in the system */
  registrationNo: string | null;
  complaint: string;
  type: JobType;
  technicianId: number | null;
  /** ISO timestamp; defaults to now (tests/seed only) */
  openedAt?: string;
};

export function createJob(db: DB, input: CreateJobInput, ctx: ServiceCtx): { id: number; jobNo: string } {
  const customer = get<{ id: number; name: string }>(db, "SELECT id, name FROM customers WHERE id = ?", input.customerId);
  if (!customer) throw new UserError("Customer not found.", { customerId: "Select a customer" });

  let registration = input.registrationNo?.trim() || null;
  if (input.machineUnitId) {
    const owned = unitsOfCustomer(db, input.customerId).some((u) => u.id === input.machineUnitId);
    if (!owned) throw new UserError("That machine is not recorded as sold to this customer.", { machineUnitId: "Not this customer's machine" });
    const open = get<{ job_no: string }>(
      db,
      "SELECT job_no FROM service_jobs WHERE machine_unit_id = ? AND status NOT IN ('completed','delivered') LIMIT 1",
      input.machineUnitId,
    );
    if (open) throw new UserError(`This machine already has an open job card (${open.job_no}).`, { machineUnitId: `Open job ${open.job_no}` });
  } else {
    const model = input.machineModel?.trim();
    if (!model) throw new UserError("Select a machine or enter the model.", { machineModel: "Enter the machine model" });
    registration = [model, registration].filter(Boolean).join(" | ");
  }

  const openedAt = input.openedAt ?? new Date().toISOString();
  if (input.type === "warranty") {
    const w = findActiveWarranty(db, input.machineUnitId, localDateOf(openedAt));
    if (!w) {
      throw new UserError("No active warranty found for this machine. Create the job as Paid service instead.", {
        type: "Machine is not under warranty",
      });
    }
  }
  if (input.technicianId) assertTechnician(db, input.technicianId);

  const jobNo = nextNumber(db, "JC");
  const { lastInsertRowid } = run(
    db,
    `INSERT INTO service_jobs(job_no, customer_id, machine_unit_id, complaint, type, status, registration_no, technician_id, labour, total, opened_at)
     VALUES(?,?,?,?,?,'received',?,?,0,0,?)`,
    jobNo,
    input.customerId,
    input.machineUnitId,
    input.complaint.trim(),
    input.type,
    registration,
    input.technicianId,
    openedAt,
  );
  ctx.audit({
    action: "service.create",
    entity: "service_job",
    entityId: lastInsertRowid,
    detail: { jobNo, customerId: input.customerId, machineUnitId: input.machineUnitId, type: input.type, technicianId: input.technicianId },
  });
  return { id: lastInsertRowid, jobNo };
}

export function changeStatus(db: DB, input: { id: number; to: JobStatus; note?: string | null }, ctx: ServiceCtx): JobStatus {
  if (!JOB_STATUSES.includes(input.to)) throw new UserError("Unknown status.");
  const job = loadJob(db, input.id);
  if (!canTransition(job.status, input.to)) {
    throw new UserError(`A job cannot move from "${STATUS_LABELS[job.status]}" to "${STATUS_LABELS[input.to]}".`);
  }
  const now = new Date().toISOString();
  if (input.to === "completed") {
    run(db, "UPDATE service_jobs SET status = ?, completed_at = ? WHERE id = ?", input.to, now, job.id);
    recalcTotal(db, job.id);
  } else if (input.to === "delivered") {
    run(db, "UPDATE service_jobs SET status = ?, delivered_at = ? WHERE id = ?", input.to, now, job.id);
  } else {
    run(db, "UPDATE service_jobs SET status = ? WHERE id = ?", input.to, job.id);
  }
  ctx.audit({
    action: "service.status",
    entity: "service_job",
    entityId: job.id,
    detail: { jobNo: job.job_no, from: job.status, to: input.to, note: input.note?.trim() || undefined },
  });
  return input.to;
}

export function setInspection(db: DB, input: { id: number; details: string | null }, ctx: ServiceCtx): void {
  const job = loadJob(db, input.id);
  assertEditable(job, "Inspection details");
  run(db, "UPDATE service_jobs SET inspection_details = ? WHERE id = ?", input.details?.trim() || null, job.id);
  ctx.audit({ action: "service.inspection", entity: "service_job", entityId: job.id, detail: { jobNo: job.job_no } });
}

export function setLabour(db: DB, input: { id: number; labour: number }, ctx: ServiceCtx): number {
  const job = loadJob(db, input.id);
  assertEditable(job, "Labour charges");
  if (job.type === "warranty" || job.type === "free_service") {
    if (input.labour !== 0) throw new UserError("Labour is not chargeable on warranty or free service jobs.", { labour: "Not chargeable" });
  }
  run(db, "UPDATE service_jobs SET labour = ? WHERE id = ?", input.labour, job.id);
  const total = recalcTotal(db, job.id);
  ctx.audit({ action: "service.labour", entity: "service_job", entityId: job.id, detail: { jobNo: job.job_no, from: job.labour, to: input.labour } });
  return total;
}

export function assignTechnician(db: DB, input: { id: number; technicianId: number | null }, ctx: ServiceCtx): void {
  const job = loadJob(db, input.id);
  if (job.status === "delivered") throw new UserError("A delivered job cannot be reassigned.");
  if (input.technicianId) assertTechnician(db, input.technicianId);
  run(db, "UPDATE service_jobs SET technician_id = ? WHERE id = ?", input.technicianId, job.id);
  ctx.audit({
    action: "service.assign",
    entity: "service_job",
    entityId: job.id,
    detail: { jobNo: job.job_no, from: job.technician_id, to: input.technicianId },
  });
}

export function addPart(db: DB, input: { jobId: number; productId: number; qty: number }, ctx: ServiceCtx): { partId: number; total: number } {
  const job = loadJob(db, input.jobId);
  assertEditable(job, "Parts");
  const product = get<{ id: number; name: string; base_price: number; kind: string; active: number }>(
    db,
    "SELECT p.id, p.name, p.base_price, c.kind, p.active FROM products p JOIN categories c ON c.id = p.category_id WHERE p.id = ?",
    input.productId,
  );
  if (!product || product.kind !== "part" || !product.active) throw new UserError("Select a spare part.", { productId: "Select a spare part" });
  if (!Number.isInteger(input.qty) || input.qty <= 0) throw new UserError("Quantity must be a whole number above zero.", { qty: "Enter a quantity" });

  // Warranty jobs are not billed for parts; price is stored as 0.
  const price = job.type === "warranty" ? 0 : product.base_price;
  moveStock(db, {
    productId: product.id,
    qtyDelta: -input.qty,
    type: "service_use",
    refType: "service_job",
    refId: job.id,
    userId: ctx.userId,
  });
  const { lastInsertRowid } = run(db, "INSERT INTO service_parts(job_id, product_id, qty, price) VALUES(?,?,?,?)", job.id, product.id, input.qty, price);
  const total = recalcTotal(db, job.id);
  ctx.audit({
    action: "service.part_add",
    entity: "service_job",
    entityId: job.id,
    detail: { jobNo: job.job_no, product: product.name, qty: input.qty, price },
  });
  return { partId: lastInsertRowid, total };
}

export function removePart(db: DB, input: { jobId: number; partId: number }, ctx: ServiceCtx): number {
  const job = loadJob(db, input.jobId);
  assertEditable(job, "Parts");
  const part = get<{ id: number; product_id: number; qty: number }>(
    db,
    "SELECT id, product_id, qty FROM service_parts WHERE id = ? AND job_id = ?",
    input.partId,
    job.id,
  );
  if (!part) throw new UserError("Part line not found.");
  run(db, "DELETE FROM service_parts WHERE id = ?", part.id);
  moveStock(db, {
    productId: part.product_id,
    qtyDelta: part.qty,
    type: "service_use",
    refType: "service_job",
    refId: job.id,
    userId: ctx.userId,
  });
  const total = recalcTotal(db, job.id);
  ctx.audit({
    action: "service.part_remove",
    entity: "service_job",
    entityId: job.id,
    detail: { jobNo: job.job_no, productId: part.product_id, qty: part.qty },
  });
  return total;
}
