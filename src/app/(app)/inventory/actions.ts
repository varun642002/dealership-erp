"use server";

import { defineAction } from "@/lib/action";
import { adjustStock, adjustmentSchema, recordSalesReturn, returnSchema, transferSchema, transferStock } from "@/lib/inventory";

const REVALIDATE = ["/inventory/stock", "/inventory/low-stock", "/products"];

export const adjustStockAction = defineAction(
  "stock.adjust",
  adjustmentSchema,
  ({ db, user, input, audit }) => {
    const r = adjustStock(db, input, user.id);
    audit({
      action: "stock.adjust",
      entity: "stock_movement",
      entityId: r.movementId,
      detail: { productId: input.productId, sku: r.sku, qtyDelta: r.qtyDelta, before: r.before, after: r.after, reason: r.reason },
    });
    return { after: r.after };
  },
  { revalidate: [...REVALIDATE, "/inventory/adjustments"] },
);

export const transferStockAction = defineAction(
  "stock.adjust",
  transferSchema,
  ({ db, user, input, audit }) => {
    const r = transferStock(db, input, user.id);
    audit({
      action: "stock.transfer",
      entity: "stock_transfer",
      entityId: r.id,
      detail: { productId: input.productId, sku: r.sku, qty: input.qty, from: input.fromLocation, to: input.toLocation },
    });
    return { id: r.id };
  },
  { revalidate: [...REVALIDATE, "/inventory/transfers"] },
);

export const recordReturnAction = defineAction(
  "stock.adjust",
  returnSchema,
  ({ db, user, input, audit }) => {
    const r = recordSalesReturn(db, input, user.id);
    audit({
      action: "sales_return.create",
      entity: "sales_return",
      entityId: r.id,
      detail: { invoice: r.invoiceNo, sku: r.sku, qty: input.qty, reason: input.reason },
    });
    return { id: r.id };
  },
  { revalidate: [...REVALIDATE, "/inventory/returns"] },
);
