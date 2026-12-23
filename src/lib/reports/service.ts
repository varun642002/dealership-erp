import "server-only";
import { all, get, type DB } from "@/lib/db";
import type { DateRange } from "@/lib/dashboard/range";

const OPENED = "date(j.opened_at, 'localtime') >= ? AND date(j.opened_at, 'localtime') <= ?";
const DONE = "j.status IN ('completed','delivered') AND date(COALESCE(j.completed_at, j.delivered_at, j.opened_at), 'localtime') >= ? AND date(COALESCE(j.completed_at, j.delivered_at, j.opened_at), 'localtime') <= ?";

export type ServiceSummary = {
  opened: number;
  completed: number;
  open: number;
  labour: number;
  parts: number;
  revenue: number;
  /** average days from opening to completion, null when nothing completed */
  avgTurnaround: number | null;
};

export function serviceSummary(db: DB, r: DateRange): ServiceSummary {
  const opened = get<{ n: number }>(db, `SELECT COUNT(*) AS n FROM service_jobs j WHERE ${OPENED}`, r.from, r.to)!.n;
  const open = get<{ n: number }>(
    db,
    `SELECT COUNT(*) AS n FROM service_jobs j WHERE j.status NOT IN ('completed','delivered') AND ${OPENED}`,
    r.from,
    r.to,
  )!.n;
  const done = get<{ n: number; labour: number; total: number; parts: number; days: number | null }>(
    db,
    `SELECT COUNT(*) AS n, COALESCE(SUM(j.labour), 0) AS labour, COALESCE(SUM(j.total), 0) AS total,
            COALESCE(SUM((SELECT SUM(sp.qty * sp.price) FROM service_parts sp WHERE sp.job_id = j.id)), 0) AS parts,
            AVG(julianday(COALESCE(j.completed_at, j.delivered_at)) - julianday(j.opened_at)) AS days
       FROM service_jobs j WHERE ${DONE}`,
    r.from,
    r.to,
  )!;
  return {
    opened,
    completed: done.n,
    open,
    labour: done.labour,
    parts: done.parts,
    revenue: done.total,
    avgTurnaround: done.days === null ? null : Math.max(0, Math.round(done.days * 10) / 10),
  };
}

export type CountRow = { label: string; jobs: number };

export function jobsByStatus(db: DB, r: DateRange): CountRow[] {
  return all<{ label: string; jobs: number }>(
    db,
    `SELECT j.status AS label, COUNT(*) AS jobs FROM service_jobs j WHERE ${OPENED} GROUP BY j.status`,
    r.from,
    r.to,
  );
}

export function jobsByType(db: DB, r: DateRange): CountRow[] {
  return all<{ label: string; jobs: number }>(
    db,
    `SELECT j.type AS label, COUNT(*) AS jobs FROM service_jobs j WHERE ${OPENED} GROUP BY j.type ORDER BY jobs DESC`,
    r.from,
    r.to,
  );
}

export type TechnicianRow = { technician: string; jobs: number; open: number; completed: number; revenue: number };

export function jobsByTechnician(db: DB, r: DateRange): TechnicianRow[] {
  return all<TechnicianRow>(
    db,
    `SELECT COALESCE(u.name, 'Unassigned') AS technician, COUNT(*) AS jobs,
            SUM(CASE WHEN j.status NOT IN ('completed','delivered') THEN 1 ELSE 0 END) AS open,
            SUM(CASE WHEN j.status IN ('completed','delivered') THEN 1 ELSE 0 END) AS completed,
            COALESCE(SUM(CASE WHEN j.status IN ('completed','delivered') THEN j.total END), 0) AS revenue
       FROM service_jobs j LEFT JOIN users u ON u.id = j.technician_id
      WHERE ${OPENED} GROUP BY technician ORDER BY jobs DESC, technician`,
    r.from,
    r.to,
  );
}

export type ServiceMonthRow = { month: string; completed: number; labour: number; parts: number; revenue: number };

export function serviceByMonth(db: DB, r: DateRange): ServiceMonthRow[] {
  return all<ServiceMonthRow>(
    db,
    `SELECT strftime('%Y-%m', COALESCE(j.completed_at, j.delivered_at, j.opened_at), 'localtime') AS month, COUNT(*) AS completed,
            COALESCE(SUM(j.labour), 0) AS labour,
            COALESCE(SUM((SELECT SUM(sp.qty * sp.price) FROM service_parts sp WHERE sp.job_id = j.id)), 0) AS parts,
            COALESCE(SUM(j.total), 0) AS revenue
       FROM service_jobs j WHERE ${DONE} GROUP BY month ORDER BY month`,
    r.from,
    r.to,
  );
}
