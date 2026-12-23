import { Skeleton, TableSkeleton } from "@/components/ui";

export default function Loading() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading enquiries">
      <div className="mb-6 space-y-2.5">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-3.5 w-72 max-w-full" />
      </div>
      <div className="rounded-xl border border-line bg-surface shadow-sm">
        <div className="flex flex-wrap gap-2.5 border-b border-line-soft p-3 sm:px-4">
          <Skeleton className="h-[38px] w-64 max-w-full" />
          <Skeleton className="h-[38px] w-36" />
          <Skeleton className="h-[38px] w-24" />
        </div>
        <TableSkeleton rows={8} cols={7} />
      </div>
    </div>
  );
}
