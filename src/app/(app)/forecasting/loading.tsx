import { CardSkeleton, Skeleton, StatCardSkeleton, TableSkeleton } from "@/components/ui";

export default function Loading() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading forecast">
      <div className="mb-6 space-y-2.5">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-3.5 w-96 max-w-full" />
      </div>
      <div className="mb-6 flex flex-wrap items-end gap-4 rounded-xl border border-line bg-surface p-4 shadow-sm">
        <Skeleton className="h-[38px] w-40" />
        <Skeleton className="h-[38px] w-64 max-w-full" />
        <Skeleton className="h-[38px] w-56" />
        <Skeleton className="ml-auto h-[38px] w-32" />
      </div>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <StatCardSkeleton key={i} />
        ))}
      </div>
      <CardSkeleton className="mb-5" height={320} />
      <div className="rounded-xl border border-line bg-surface shadow-sm">
        <TableSkeleton rows={5} cols={6} />
      </div>
    </div>
  );
}
