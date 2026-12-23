"use server";

import { z } from "zod";
import { defineAction } from "@/lib/action";
import { UserError } from "@/lib/errors";
import { nextNumber } from "@/lib/numbering";
import { createDraftPurchaseOrders, groupBySupplier } from "@/lib/reorder/createPo";
import { getReorderRecommendations } from "@/lib/reorder/recommendations";
import { zId } from "@/lib/validation";

const schema = z.object({
  productId: z.preprocess(
    (v) => (Array.isArray(v) ? v : v === undefined ? [] : [v]),
    z.array(zId).min(1, "Select at least one product"),
  ),
});

/**
 * Creates DRAFT purchase orders (source 'reorder_recommendation'), one per supplier, for the selected rows.
 * Quantities are recomputed on the server from the current recommendation; nothing is trusted from the browser.
 */
export const createPurchaseOrdersFromReorder = defineAction(
  "reorder.createpo",
  schema,
  ({ db, input, audit }) => {
    const wanted = new Set(input.productId);
    const rows = getReorderRecommendations(db).filter((i) => wanted.has(i.productId));
    if (rows.length === 0) throw new UserError("The selected products were not found.");
    const orderable = rows.filter((i) => i.recommended > 0);
    if (orderable.length === 0) throw new UserError("None of the selected products needs ordering right now.");

    const { groups, noSupplier } = groupBySupplier(
      orderable.map((i) => ({ productId: i.productId, supplierId: i.supplierId, qty: i.recommended, unitCost: i.unitCost, leadTimeDays: i.leadTimeDays })),
    );
    if (noSupplier.length) {
      const names = orderable.filter((i) => noSupplier.includes(i.productId)).map((i) => i.name).join(", ");
      throw new UserError(`No supplier is set for: ${names}. Assign a supplier to the product first.`);
    }

    const created = createDraftPurchaseOrders(db, groups, () => nextNumber(db, "PO"));
    for (const po of created) {
      audit({
        action: "reorder.createpo",
        entity: "purchase_order",
        entityId: po.id,
        detail: { no: po.no, supplierId: po.supplierId, lines: po.lines, total: po.total, source: "reorder_recommendation" },
      });
    }
    return { orders: created.map((c) => ({ id: c.id, no: c.no })) };
  },
  { revalidate: ["/reorder", "/procurement/orders"] },
);
