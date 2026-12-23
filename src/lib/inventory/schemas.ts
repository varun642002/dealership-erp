import { z } from "zod";
import { zId, zOptId, zReqText } from "@/lib/validation";

export const LOCATIONS = ["Warehouse", "Showroom", "Service workshop"] as const;
export type Location = (typeof LOCATIONS)[number];

const qty = z.coerce.number().int("Whole numbers only").positive("Enter a quantity above 0").max(100000);

export const adjustmentSchema = z.object({
  productId: zId,
  direction: z.enum(["increase", "decrease"]),
  qty,
  reason: zReqText(200).refine((v) => v.length >= 3, "Give a short reason"),
});
export type AdjustmentInput = z.output<typeof adjustmentSchema>;

export const transferSchema = z
  .object({
    productId: zId,
    qty,
    fromLocation: z.enum(LOCATIONS),
    toLocation: z.enum(LOCATIONS),
  })
  .refine((v) => v.fromLocation !== v.toLocation, { path: ["toLocation"], message: "Choose a different location" });
export type TransferInput = z.output<typeof transferSchema>;

export const returnSchema = z.object({
  invoiceId: zId,
  productId: zId,
  machineUnitId: zOptId,
  qty,
  reason: zReqText(200),
});
export type ReturnInput = z.output<typeof returnSchema>;
