/** Pure CRM constants/labels (safe for client and server, and for node:test). */

export const FARMER_TYPES = ["small_farmer", "large_farmer", "contractor", "agri_business", "institution"] as const;
export type FarmerType = (typeof FARMER_TYPES)[number];
export const FARMER_TYPE_LABELS: Record<FarmerType, string> = {
  small_farmer: "Small farmer",
  large_farmer: "Large farmer",
  contractor: "Contractor",
  agri_business: "Agri business",
  institution: "Institution",
};

export const ENQUIRY_STATUSES = ["new", "contacted", "quoted", "won", "lost"] as const;
export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];
export const ENQUIRY_STATUS_LABELS: Record<EnquiryStatus, string> = {
  new: "New",
  contacted: "Contacted",
  quoted: "Quoted",
  won: "Won",
  lost: "Lost",
};
export const ENQUIRY_STATUS_TONES: Record<EnquiryStatus, "blue" | "amber" | "earth" | "green" | "red"> = {
  new: "blue",
  contacted: "amber",
  quoted: "earth",
  won: "green",
  lost: "red",
};
/** Pipeline order, used for "only move forward" status updates. */
export const ENQUIRY_STATUS_RANK: Record<EnquiryStatus, number> = { new: 0, contacted: 1, quoted: 2, won: 3, lost: 3 };

export const ENQUIRY_SOURCES = ["walk-in", "phone", "referral", "exhibition", "social"] as const;
export type EnquirySource = (typeof ENQUIRY_SOURCES)[number];
export const ENQUIRY_SOURCE_LABELS: Record<EnquirySource, string> = {
  "walk-in": "Walk-in",
  phone: "Phone call",
  referral: "Referral",
  exhibition: "Exhibition / mela",
  social: "Social media",
};

export function isEnquiryStatus(v: unknown): v is EnquiryStatus {
  return typeof v === "string" && (ENQUIRY_STATUSES as readonly string[]).includes(v);
}

export function sourceLabel(v: string | null | undefined): string {
  if (!v) return "-";
  return ENQUIRY_SOURCE_LABELS[v as EnquirySource] ?? v;
}

export function farmerTypeLabel(v: string | null | undefined): string {
  if (!v) return "-";
  return FARMER_TYPE_LABELS[v as FarmerType] ?? v;
}

/** Display customer id, e.g. 7 -> "CUST-0007". */
export function customerCode(id: number): string {
  return `CUST-${String(id).padStart(4, "0")}`;
}

/** Strip spaces/hyphens so "98940 10001" and "98940-10001" compare equal. */
export function normalizePhone(raw: string): string {
  return raw.replace(/[\s-]/g, "");
}

/** Neutralise spreadsheet formula injection and quote a CSV cell. */
export function csvCell(value: unknown): string {
  let s = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  if (/[",\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
  return s;
}
