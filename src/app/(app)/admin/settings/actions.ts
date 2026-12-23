"use server";

import { z } from "zod";
import { defineAction } from "@/lib/action";
import { setSetting } from "@/lib/settings";
import { zText } from "@/lib/validation";

const schema = z.object({
  dealer_name: zText(100).min(1, "Required"),
  dealer_state: zText(60).min(1, "Required"),
  dealer_gstin: zText(15).regex(/^$|^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/, "Invalid GSTIN"),
  dealer_address: zText(300),
  dealer_phone: zText(30),
  dealer_email: zText(100),
  default_warranty_months: z.coerce.number().int().min(0).max(120),
  quotation_validity_days: z.coerce.number().int().min(1).max(365),
});

export const saveSettings = defineAction(
  "settings.edit",
  schema,
  ({ db, input, audit }) => {
    for (const [k, v] of Object.entries(input)) setSetting(db, k, String(v));
    audit({ action: "settings.update", entity: "settings", detail: input });
    return undefined;
  },
  { revalidate: ["/admin/settings", "/dashboard"] },
);
