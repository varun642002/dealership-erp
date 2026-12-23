import { cn } from "@/lib/cn";

export function Skeleton({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return <div aria-hidden className={cn("skeleton h-4 w-full", className)} style={style} />;
}

export function TableSkeleton({ rows = 6, cols = 5, className }: { rows?: number; cols?: number; className?: string }) {
  return (
    <div className={cn("overflow-hidden", className)} aria-busy="true" aria-label="Loading">
      <div className="flex gap-6 border-b border-line bg-surface-2 px-4 py-3">
        {Array.from({ length: cols }).map((_, i) => (
          <Skeleton key={i} className="h-3 flex-1" />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex items-center gap-6 border-b border-line-soft px-4 py-3.5 last:border-0">
          {Array.from({ length: cols }).map((_, c) => (
            <Skeleton key={c} className="h-3.5 flex-1" style={{ maxWidth: c === 0 ? "none" : `${70 + ((r * 7 + c * 13) % 30)}%` }} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function StatCardSkeleton() {
  return (
    <div className="rounded-xl border border-line bg-surface p-4 shadow-sm" aria-hidden>
      <div className="flex items-center justify-between">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="size-8 rounded-lg" />
      </div>
      <Skeleton className="mt-4 h-7 w-28" />
      <Skeleton className="mt-3 h-3 w-36" />
    </div>
  );
}

export function CardSkeleton({ className, height = 180, title = true }: { className?: string; height?: number; title?: boolean }) {
  return (
    <div className={cn("rounded-xl border border-line bg-surface shadow-sm", className)} aria-busy="true" aria-label="Loading">
      {title && (
        <div className="border-b border-line-soft px-5 py-4">
          <Skeleton className="h-4 w-40" />
        </div>
      )}
      <div className="p-5">
        <Skeleton style={{ height }} className="rounded-lg" />
      </div>
    </div>
  );
}
