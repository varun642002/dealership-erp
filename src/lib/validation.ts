import { z } from "zod";
import { toPaise } from "@/lib/money";

const emptyToNull = (v: unknown) => (v === "" || v === undefined ? null : v);

/** Positive integer id (accepts form strings). */
export const zId = z.coerce.number().int().positive();
/** Optional id: empty string/undefined/null -> null. */
export const zOptId = z.preprocess(emptyToNull, z.coerce.number().int().positive().nullable());
export const zText = (max = 200) => z.string().trim().max(max);
export const zReqText = (max = 200) => z.string().trim().min(1, "Required").max(max);
/** Optional text: empty -> null. */
export const zOptText = (max = 500) => z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : (v ?? null)), z.string().trim().max(max).nullable());
/** Rupee amount typed by a user ("1,25,000.50") -> integer paise. */
export const zRupees = z
  .union([z.string(), z.number()])
  .transform((v) => toPaise(v))
  .pipe(z.number().int().min(0, "Must be 0 or more"));
export const zDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
export const zPhone = z.string().trim().regex(/^[+\d][\d\s-]{6,15}$/, "Enter a valid phone number");
export const zNewSecretText = z
  .string()
  .min(8, "At least 8 characters")
  .max(100)
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), "Must contain a letter and a digit");
