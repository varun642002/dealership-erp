import { Card, CardBody } from "@/components/ui";

export function SectionTitle({ id, title, description, action }: { id: string; title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div id={id} className="mb-3 flex scroll-mt-20 flex-wrap items-end justify-between gap-2">
      <div>
        <h2 className="text-lg font-semibold text-stone-900">{title}</h2>
        {description && <p className="text-sm text-stone-500">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function SectionSkeleton({ title }: { title: string }) {
  return (
    <section className="mb-10" aria-busy="true">
      <h2 className="mb-3 text-lg font-semibold text-stone-900">{title}</h2>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-xl border border-stone-200 bg-stone-100" />
        ))}
      </div>
      <Card className="mt-4">
        <CardBody>
          <div className="h-48 animate-pulse rounded-lg bg-stone-100" />
        </CardBody>
      </Card>
    </section>
  );
}

export function Delta({ pct }: { pct: number | null }) {
  if (pct === null) return <span className="text-stone-400">n/a</span>;
  const up = pct >= 0;
  return (
    <span className={up ? "text-brand-700" : "text-red-700"}>
      {up ? "▲" : "▼"} {Math.abs(pct).toFixed(1)}%
    </span>
  );
}
