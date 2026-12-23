import { CardSkeleton, Skeleton, StatCardSkeleton, TableSkeleton } from "@/components/ui";

export default function Loading() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading report">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2.5">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-3.5 w-96 max-w-full" />
        </div>
        <Skeleton className="h-[38px] w-40" />
      </div>
      <div className="mb-5 flex flex-wrap items-end gap-3 rounded-xl border border-line bg-surface p-3 shadow-sm">
        <Skeleton className="h-[38px] w-40" />
        <Skeleton className="h-[38px] w-40" />
        <Skeleton className="h-[38px] w-20" />
      </div>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <StatCardSkeleton key={i} />
        ))}
      </div>
      <CardSkeleton className="mb-5" height={220} />
      <div className="rounded-xl border border-line bg-surface shadow-sm">
        <TableSkeleton rows={6} cols={5} />
      </div>
    </div>
  );
}
