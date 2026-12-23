import { Skeleton, TableSkeleton } from "@/components/ui";

export default function Loading() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading reorder planning">
      <div className="mb-6 space-y-2.5">
        <Skeleton className="h-7 w-64" />
        <Skeleton className="h-3.5 w-96 max-w-full" />
      </div>
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-start gap-3.5 rounded-xl border border-line bg-surface p-4 shadow-sm">
            <Skeleton className="size-10 rounded-xl" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-7 w-14" />
              <Skeleton className="h-3 w-40" />
            </div>
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-line bg-surface shadow-sm">
        <div className="flex gap-2.5 border-b border-line-soft p-3">
          <Skeleton className="h-[38px] w-64" />
          <Skeleton className="h-[38px] w-36" />
          <Skeleton className="h-[38px] w-36" />
        </div>
        <TableSkeleton rows={8} cols={7} />
      </div>
    </div>
  );
}
