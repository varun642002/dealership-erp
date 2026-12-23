import { Skeleton, TableSkeleton } from "@/components/ui";

export default function Loading() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading products">
      <div className="mb-6 space-y-2.5">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-3.5 w-80 max-w-full" />
        <Skeleton className="mt-5 h-9 w-72 max-w-full" />
      </div>
      <div className="rounded-xl border border-line bg-surface shadow-sm">
        <div className="flex flex-wrap gap-2.5 border-b border-line-soft p-4">
          <Skeleton className="h-[38px] w-64 max-w-full" />
          <Skeleton className="h-[38px] w-28" />
          <Skeleton className="h-[38px] w-20" />
        </div>
        <TableSkeleton rows={8} cols={7} />
      </div>
    </div>
  );
}
