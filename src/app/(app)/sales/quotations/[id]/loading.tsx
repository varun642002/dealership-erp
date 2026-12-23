import { CardSkeleton, Skeleton } from "@/components/ui";

export default function Loading() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading document">
      <div className="mb-6 space-y-2.5">
        <Skeleton className="h-3.5 w-20" />
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-3.5 w-72 max-w-full" />
      </div>
      <CardSkeleton className="mb-5" height={60} title={false} />
      <CardSkeleton className="mb-5" height={80} />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <CardSkeleton height={520} title={false} />
        <div className="space-y-5">
          <CardSkeleton height={140} />
          <CardSkeleton height={140} />
        </div>
      </div>
    </div>
  );
}
