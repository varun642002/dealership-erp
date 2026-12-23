import { Skeleton, StatCardSkeleton, TableSkeleton } from "@/components/ui";

/** Route skeleton for list pages: header, optional KPI strip, toolbar and table. */
export function ListSkeleton({ stats = 4, cols = 6, rows = 8 }: { stats?: number; cols?: number; rows?: number }) {
  return (
    <div role="status" aria-busy="true" aria-label="Loading page">
      <div className="mb-6 space-y-2.5">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-3.5 w-96 max-w-full" />
      </div>
      {stats > 0 && (
        <div className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {Array.from({ length: stats }, (_, i) => (
            <StatCardSkeleton key={i} />
          ))}
        </div>
      )}
      <div className="rounded-xl border border-line bg-surface shadow-sm">
        <div className="flex flex-wrap gap-2.5 border-b border-line-soft p-3 sm:px-4">
          <Skeleton className="h-[38px] w-64 max-w-full" />
          <Skeleton className="h-[38px] w-24" />
        </div>
        <TableSkeleton rows={rows} cols={cols} />
      </div>
    </div>
  );
}
