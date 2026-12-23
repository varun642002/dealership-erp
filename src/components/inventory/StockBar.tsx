import { ProgressBar } from "@/components/ui";
import { cn } from "@/lib/cn";
import { getStockStatus, type StockLevels } from "@/lib/inventory/status";

const TONE = { ok: "success", low: "warning", critical: "danger" } as const;
const TEXT = { ok: "text-ink", low: "text-warning-ink", critical: "text-danger-ink" } as const;

/** Quantity with a mini bar showing stock against twice the reorder level. */
export function StockBar({ product, align = "right", showQty = true, className }: { product: StockLevels; align?: "left" | "right"; showQty?: boolean; className?: string }) {
  const s = getStockStatus(product);
  const max = Math.max(product.reorder_level * 2, product.stock_qty, 1);
  return (
    <div className={cn("flex w-24 flex-col gap-1", align === "right" ? "ml-auto items-end" : "items-start", className)}>
      {showQty && <span className={cn("font-semibold tabular-nums", TEXT[s])}>{product.stock_qty}</span>}
      <ProgressBar value={product.stock_qty} max={max} tone={TONE[s]} size="sm" label={`Stock ${product.stock_qty}, reorder at ${product.reorder_level}`} />
    </div>
  );
}
