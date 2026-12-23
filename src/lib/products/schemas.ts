import { z } from "zod";
import { zId, zOptId, zOptText, zReqText, zRupees } from "@/lib/validation";

const bool = z.preprocess((v) => v === "on" || v === "1" || v === "true" || v === true, z.boolean());
const int0 = (max = 100000) => z.coerce.number().int("Whole numbers only").min(0, "Must be 0 or more").max(max);
const optNum = z.preprocess(
  (v) => (v === "" || v === undefined || v === null ? null : v),
  z.coerce.number().min(0, "Must be 0 or more").max(100000).nullable(),
);

const productFields = {
  sku: zReqText(40).transform((v) => v.toUpperCase()),
  name: zReqText(150),
  categoryId: zId,
  brand: zOptText(60),
  model: zOptText(60),
  hp: optNum,
  capacity: zOptText(60),
  purchasePrice: zRupees,
  basePrice: zRupees,
  gstRate: z.coerce.number().min(0, "0 to 100").max(100, "0 to 100"),
  hsn: zOptText(12),
  warrantyMonths: int0(240),
  supplierId: zOptId,
  reorderLevel: int0(),
  safetyStock: int0(),
  leadTimeDays: int0(365),
};

export const createProductSchema = z.object({
  ...productFields,
  serialized: bool,
  openingStock: int0().default(0),
});
export type CreateProductInput = z.output<typeof createProductSchema>;

export const updateProductSchema = z.object({
  id: zId,
  ...productFields,
  active: bool,
});
export type UpdateProductInput = z.output<typeof updateProductSchema>;

export const categorySchema = z.object({
  name: zReqText(60),
  kind: z.enum(["machine", "part"]),
});
export const renameCategorySchema = z.object({ id: zId, name: zReqText(60) });

const unitFields = {
  serialNo: zOptText(60),
  chassisNo: zReqText(60),
  engineNo: zOptText(60),
  mfgYear: z.preprocess(
    (v) => (v === "" || v === undefined ? null : v),
    z.coerce.number().int().min(1990, "Check the year").max(2100, "Check the year").nullable(),
  ),
  cost: zRupees,
};
export const addUnitSchema = z.object({ productId: zId, ...unitFields });
export const updateUnitSchema = z.object({ id: zId, ...unitFields });
export type AddUnitInput = z.output<typeof addUnitSchema>;
export type UpdateUnitInput = z.output<typeof updateUnitSchema>;
