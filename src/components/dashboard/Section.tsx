import { Card, CardBody, Skeleton, StatCardSkeleton } from "@/components/ui";

export function SectionTitle({ id, title, description, action }: { id: string; title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div id={id} className="mb-4 flex scroll-mt-32 flex-wrap items-end justify-between gap-x-4 gap-y-2">
      <div>
        <h2 className="text-[19px] font-semibold tracking-tight text-ink">{title}</h2>
        {description && <p className="mt-0.5 text-body text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function SectionSkeleton({ title }: { title: string }) {
  return (
    <section className="mb-12" aria-busy="true">
      <h2 className="mb-4 text-[19px] font-semibold tracking-tight text-ink">{title}</h2>
      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <StatCardSkeleton key={i} />
        ))}
      </div>
      <Card>
        <CardBody>
          <Skeleton className="h-48 rounded-lg" />
        </CardBody>
      </Card>
    </section>
  );
}

/** Inline percent change used inside hint text. For a standalone chip use <DeltaChip/> from the UI kit. */
export function Delta({ pct }: { pct: number | null }) {
  if (pct === null) return <span className="text-faint">n/a</span>;
  const up = pct >= 0;
  return (
    <span className={`font-medium tabular-nums ${up ? "text-success-ink" : "text-danger-ink"}`}>
      {up ? "\u25B2" : "\u25BC"} {Math.abs(pct).toFixed(1)}%
    </span>
  );
}
