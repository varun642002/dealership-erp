import { CardSkeleton, Skeleton } from "@/components/ui";

export default function Loading() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading product">
      <div className="mb-6 space-y-2.5">
        <Skeleton className="h-3.5 w-20" />
        <Skeleton className="h-7 w-72 max-w-full" />
        <Skeleton className="h-3.5 w-48" />
      </div>
      <CardSkeleton className="mb-5" title={false} height={88} />
      <div className="grid gap-5 lg:grid-cols-3">
        <CardSkeleton className="lg:col-span-2" height={240} />
        <CardSkeleton height={240} />
      </div>
    </div>
  );
}
