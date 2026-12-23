import { cn } from "@/lib/cn";

const FILL = { critical: "bg-danger", reorder_soon: "bg-warning", sufficient: "bg-success" } as const;
const FILL_SOFT = { critical: "bg-danger/35", reorder_soon: "bg-warning/40", sufficient: "bg-success/35" } as const;

/** Stock on hand (solid) plus incoming (lighter) against the target stock marker. */
export function StockBar({ stock, incoming, target, status }: { stock: number; incoming: number; target: number; status: keyof typeof FILL }) {
  const scale = Math.max(target, stock + incoming, 1);
  const pct = (v: number) => `${Math.min(100, Math.max(0, (v / scale) * 100))}%`;
  const t = Math.ceil(target);
  return (
    <div className="w-36" title={`Stock ${stock}, incoming ${incoming}, target ${t}`}>
      <div role="img" aria-label={`Stock ${stock}, incoming ${incoming}, target ${t}`} className="relative h-2 rounded-full bg-stone-100">
        <div className={cn("absolute inset-y-0 left-0 rounded-full", FILL[status])} style={{ width: pct(stock) }} />
        {incoming > 0 && <div className={cn("absolute inset-y-0 rounded-r-full", FILL_SOFT[status])} style={{ left: pct(stock), width: pct(Math.min(incoming, scale - stock)) }} />}
        <div className="absolute -top-0.5 h-3 w-0.5 rounded-full bg-ink" style={{ left: `calc(${pct(target)} - 1px)` }} />
      </div>
      <p className="mt-1 text-small tabular-nums text-muted">
        <span className="font-medium text-ink">{stock}</span>
        {incoming > 0 && <> + {incoming} due</>} of {t}
      </p>
    </div>
  );
}
