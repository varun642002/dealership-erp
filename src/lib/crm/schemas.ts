import { z } from "zod";
import { zDate, zId, zOptId, zOptText, zPhone, zReqText, zRupees } from "@/lib/validation";
import { ENQUIRY_SOURCES, ENQUIRY_STATUSES, FARMER_TYPES } from "./constants";

const emptyToNull = (v: unknown) => (v === "" || v === undefined || v === null ? null : v);
const checkbox = z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean());

const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/;

export const customerFields = {
  name: zReqText(100),
  phone: zPhone,
  village: zOptText(100),
  district: zOptText(100),
  state: zOptText(100),
  gstin: z.preprocess(
    (v) => (typeof v === "string" ? v.trim().toUpperCase() || null : null),
    z.string().regex(GSTIN_RE, "Enter a valid 15-character GSTIN").nullable(),
  ),
  land_acres: z.preprocess(emptyToNull, z.coerce.number().min(0, "Must be 0 or more").max(100000).nullable()),
  crops: zOptText(200),
  email: z.preprocess(
    (v) => (typeof v === "string" ? v.trim() || null : null),
    z.string().email("Enter a valid email").max(120).nullable(),
  ),
  farmer_type: z.preprocess(emptyToNull, z.enum(FARMER_TYPES).nullable()),
  preferred_machinery: zOptText(150),
};

export const customerCreateSchema = z.object({ ...customerFields, allowDuplicate: checkbox });
export const customerUpdateSchema = z.object({ id: zId, ...customerFields, allowDuplicate: checkbox });

export const enquiryCreateSchema = z
  .object({
    customer_id: zOptId,
    new_name: zOptText(100),
    new_phone: zOptText(20),
    new_village: zOptText(100),
    new_district: zOptText(100),
    product_id: zOptId,
    source: z.preprocess(emptyToNull, z.enum(ENQUIRY_SOURCES).nullable()),
    budget: z.preprocess(emptyToNull, zRupees.nullable()),
    assigned_to: zOptId,
    notes: zOptText(2000),
    allowDuplicate: checkbox,
  })
  .superRefine((v, ctx) => {
    if (v.customer_id !== null) return;
    if (!v.new_name) ctx.addIssue({ code: "custom", path: ["new_name"], message: "Enter the customer's name" });
    if (!v.new_phone) ctx.addIssue({ code: "custom", path: ["new_phone"], message: "Enter the customer's phone" });
    else if (!zPhone.safeParse(v.new_phone).success) ctx.addIssue({ code: "custom", path: ["new_phone"], message: "Enter a valid phone number" });
  });

export const enquiryUpdateSchema = z.object({
  id: zId,
  product_id: zOptId,
  source: z.preprocess(emptyToNull, z.enum(ENQUIRY_SOURCES).nullable()),
  budget: z.preprocess(emptyToNull, zRupees.nullable()),
  assigned_to: zOptId,
});

export const enquiryStatusSchema = z.object({ id: zId, status: z.enum(ENQUIRY_STATUSES) });
export const enquiryNoteSchema = z.object({ id: zId, note: zReqText(1000) });

export const followupAddSchema = z.object({
  enquiry_id: zId,
  due_date: zDate,
  note: zOptText(300),
});
export const followupIdSchema = z.object({ id: zId });
export const followupDoneSchema = z.object({ id: zId, done: checkbox });
