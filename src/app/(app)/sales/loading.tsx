import { Skeleton, TableSkeleton } from "@/components/ui";

export default function Loading() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2.5">
          <Skeleton className="h-7 w-44" />
          <Skeleton className="h-3.5 w-72 max-w-full" />
        </div>
        <Skeleton className="h-[38px] w-36" />
      </div>
      <div className="rounded-xl border border-line bg-surface shadow-sm">
        <div className="flex flex-wrap gap-2 border-b border-line-soft p-4">
          <Skeleton className="h-8 w-16 rounded-full" />
          <Skeleton className="h-8 w-20 rounded-full" />
          <Skeleton className="h-8 w-20 rounded-full" />
          <Skeleton className="h-8 w-24 rounded-full" />
        </div>
        <TableSkeleton rows={8} cols={6} />
      </div>
    </div>
  );
}
