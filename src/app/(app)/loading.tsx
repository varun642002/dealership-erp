import { CardSkeleton, Skeleton, StatCardSkeleton, TableSkeleton } from "@/components/ui";

export default function Loading() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading page">
      <div className="mb-6 space-y-2.5">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-3.5 w-80 max-w-full" />
      </div>
      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <StatCardSkeleton key={i} />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <CardSkeleton className="lg:col-span-2" height={220} />
        <CardSkeleton height={220} />
      </div>
      <div className="mt-5 rounded-xl border border-line bg-surface shadow-sm">
        <TableSkeleton rows={5} cols={5} />
      </div>
    </div>
  );
}
