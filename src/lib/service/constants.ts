/** Pure service-module constants (safe to import from client components). */

export const JOB_STATUSES = ["received", "inspection", "in_progress", "waiting_parts", "completed", "delivered"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const JOB_TYPES = ["paid", "warranty", "free_service"] as const;
export type JobType = (typeof JOB_TYPES)[number];

export const STATUS_LABELS: Record<JobStatus, string> = {
  received: "Received",
  inspection: "Inspection",
  in_progress: "In progress",
  waiting_parts: "Waiting for parts",
  completed: "Completed",
  delivered: "Delivered",
};

export const TYPE_LABELS: Record<JobType, string> = {
  paid: "Paid service",
  warranty: "Warranty claim",
  free_service: "Free service",
};

export type StatusTone = "gray" | "green" | "red" | "amber" | "blue" | "earth";

export const STATUS_TONES: Record<JobStatus, StatusTone> = {
  received: "gray",
  inspection: "blue",
  in_progress: "amber",
  waiting_parts: "red",
  completed: "green",
  delivered: "earth",
};

/** Allowed status transitions. waiting_parts can return to in_progress; nothing moves backwards otherwise. */
export const TRANSITIONS: Record<JobStatus, readonly JobStatus[]> = {
  received: ["inspection"],
  inspection: ["in_progress", "waiting_parts"],
  in_progress: ["waiting_parts", "completed"],
  waiting_parts: ["in_progress"],
  completed: ["delivered"],
  delivered: [],
};

export function canTransition(from: JobStatus, to: JobStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

/** Charges, parts and inspection can change only while the job is not yet completed. */
export function isEditable(status: JobStatus): boolean {
  return status !== "completed" && status !== "delivered";
}

export const OPEN_STATUSES: readonly JobStatus[] = ["received", "inspection", "in_progress", "waiting_parts"];

/** Periodic service interval for the "service due" list (no engine-hour meter data is stored, so date based). */
export const SERVICE_INTERVAL_DAYS = 180;
export const WARRANTY_EXPIRING_DAYS = 30;

export function isJobStatus(v: unknown): v is JobStatus {
  return typeof v === "string" && (JOB_STATUSES as readonly string[]).includes(v);
}
