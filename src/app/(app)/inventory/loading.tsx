import { Skeleton, StatCardSkeleton, TableSkeleton } from "@/components/ui";

export default function Loading() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading inventory">
      <div className="mb-6 space-y-2.5">
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-3.5 w-80 max-w-full" />
        <Skeleton className="mt-5 h-9 w-96 max-w-full" />
      </div>
      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <StatCardSkeleton key={i} />
        ))}
      </div>
      <div className="rounded-xl border border-line bg-surface shadow-sm">
        <div className="flex flex-wrap gap-2.5 border-b border-line-soft p-4">
          <Skeleton className="h-[38px] w-64 max-w-full" />
          <Skeleton className="h-[38px] w-32" />
          <Skeleton className="h-[38px] w-32" />
        </div>
        <TableSkeleton rows={8} cols={7} />
      </div>
    </div>
  );
}
