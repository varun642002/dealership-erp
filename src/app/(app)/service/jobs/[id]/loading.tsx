import { CardSkeleton, Skeleton } from "@/components/ui";

export default function Loading() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading job card">
      <div className="mb-6 space-y-2.5">
        <Skeleton className="h-7 w-44" />
        <Skeleton className="h-3.5 w-80 max-w-full" />
      </div>
      <CardSkeleton className="mb-5" height={56} />
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <CardSkeleton height={120} />
          <CardSkeleton height={160} />
        </div>
        <div className="space-y-5">
          <CardSkeleton height={100} />
          <CardSkeleton height={140} />
        </div>
      </div>
    </div>
  );
}
