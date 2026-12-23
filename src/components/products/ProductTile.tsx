import Link from "next/link";
import { Cog, Tractor } from "lucide-react";
import { Badge } from "@/components/ui";
import { StockBadge } from "@/components/inventory/StockBadge";
import { StockBar } from "@/components/inventory/StockBar";
import { cn } from "@/lib/cn";
import { formatINR } from "@/lib/money";

/** Image-less placeholder: a tinted tile with a tractor (machinery) or cog (spare part). */
export function ProductTile({ kind, size = "md", className }: { kind: "machine" | "part"; size?: "sm" | "md" | "lg"; className?: string }) {
  const Icon = kind === "machine" ? Tractor : Cog;
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center ring-1",
        kind === "machine" ? "bg-earth-soft text-earth-ink ring-earth/20" : "bg-info-soft text-info-ink ring-info/20",
        size === "sm" && "size-9 rounded-lg [&_svg]:size-[18px]",
        size === "md" && "size-11 rounded-xl [&_svg]:size-5",
        size === "lg" && "size-16 rounded-2xl [&_svg]:size-8",
        className,
      )}
    >
      <Icon strokeWidth={1.75} />
    </span>
  );
}

export type ProductCardData = {
  id: number;
  sku: string;
  name: string;
  category: string;
  kind: "machine" | "part";
  spec: string;
  base_price: number;
  stock_qty: number;
  reorder_level: number;
  safety_stock: number;
  active: number;
};

/** Card view of a product for the grid layout on the product list. */
export function ProductCard({ p }: { p: ProductCardData }) {
  return (
    <Link
      href={`/products/${p.id}`}
      className={cn(
        "group flex flex-col rounded-xl border border-line bg-surface p-4 shadow-sm transition-[box-shadow,transform,border-color] duration-200 hover:-translate-y-px hover:border-line-strong hover:shadow-md",
        !p.active && "opacity-70",
      )}
    >
      <div className="flex items-start gap-3">
        <ProductTile kind={p.kind} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium text-ink group-hover:text-brand-700">{p.name}</p>
          <p className="truncate text-small text-muted">
            {p.sku}
            {!p.active && " - inactive"}
          </p>
        </div>
        <StockBadge product={p} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <Badge tone={p.kind === "machine" ? "earth" : "info"} dot={false}>{p.category}</Badge>
        {p.spec && <span className="text-small text-muted">{p.spec}</span>}
      </div>
      <div className="mt-4 flex items-end justify-between gap-3 border-t border-line-soft pt-3">
        <div>
          <p className="text-label text-muted">Selling price</p>
          <p className="text-section tnum text-ink">{formatINR(p.base_price)}</p>
        </div>
        <div>
          <p className="text-right text-label text-muted">In stock</p>
          <StockBar product={p} />
        </div>
      </div>
    </Link>
  );
}
