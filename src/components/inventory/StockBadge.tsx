import { Badge } from "@/components/ui";
import { getStockStatus, STOCK_STATUS_LABEL, type StockLevels } from "@/lib/inventory/status";

const TONE = { ok: "success", low: "warning", critical: "danger" } as const;

export function StockBadge({ product }: { product: StockLevels }) {
  const s = getStockStatus(product);
  return <Badge tone={TONE[s]}>{STOCK_STATUS_LABEL[s]}</Badge>;
}
