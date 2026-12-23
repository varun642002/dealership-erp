import { cn } from "@/lib/cn";
import { formatINR } from "@/lib/money";
import { AGEING_BUCKETS, type AgeingBucket } from "@/lib/accounts";

const BAR: Record<AgeingBucket, string> = { "0-30": "bg-success", "31-60": "bg-warning", "61-90": "bg-earth", "90+": "bg-danger" };
const TEXT: Record<AgeingBucket, string> = { "0-30": "text-success-ink", "31-60": "text-warning-ink", "61-90": "text-earth-ink", "90+": "text-danger-ink" };

/** Segmented ageing summary: one bar split by bucket, with an amount legend underneath. Amounts are paise. */
export function AgeingBar({
  title,
  total,
  buckets,
  hint,
}: {
  title: string;
  total: number;
  buckets: Record<AgeingBucket, number>;
  hint?: React.ReactNode;
}) {
  const sum = AGEING_BUCKETS.reduce((s, b) => s + buckets[b], 0);
  return (
    <div className="mb-5 rounded-xl border border-line bg-surface p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
        <div>
          <p className="text-small font-medium text-muted">{title}</p>
          <p className="text-kpi tnum text-ink">{formatINR(total)}</p>
        </div>
        {hint && <p className="text-small text-muted">{hint}</p>}
      </div>
      <div
        role="img"
        aria-label={`Ageing split: ${AGEING_BUCKETS.map((b) => `${b} days ${formatINR(buckets[b])}`).join(", ")}`}
        className="mt-4 flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full bg-stone-100"
      >
        {sum > 0 &&
          AGEING_BUCKETS.filter((b) => buckets[b] > 0).map((b) => (
            <span key={b} className={cn("h-full first:rounded-l-full last:rounded-r-full", BAR[b])} style={{ width: `${(buckets[b] / sum) * 100}%` }} />
          ))}
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
        {AGEING_BUCKETS.map((b) => {
          const pct = sum > 0 ? Math.round((buckets[b] / sum) * 100) : 0;
          return (
            <div key={b} className="min-w-0">
              <dt className="flex items-center gap-1.5 text-small text-muted">
                <span aria-hidden className={cn("size-2 rounded-full", BAR[b])} />
                {b} days
              </dt>
              <dd className={cn("mt-0.5 truncate text-section tnum", buckets[b] > 0 && b === "90+" ? TEXT[b] : "text-ink")}>{formatINR(buckets[b])}</dd>
              <dd className="text-label text-faint tnum">{pct}% of total</dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
