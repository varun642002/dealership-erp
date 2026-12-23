import { cn } from "@/lib/cn";

export type DescriptionItem = { label: React.ReactNode; value: React.ReactNode; /** span across all columns */ wide?: boolean };

/** Zoho-style record detail grid: muted label above, value below. Empty values show an em dash. */
export function DescriptionList({
  items,
  columns = 2,
  className,
}: {
  items: DescriptionItem[];
  columns?: 1 | 2 | 3 | 4;
  className?: string;
}) {
  const cols = { 1: "", 2: "sm:grid-cols-2", 3: "sm:grid-cols-2 lg:grid-cols-3", 4: "sm:grid-cols-2 lg:grid-cols-4" }[columns];
  return (
    <dl className={cn("grid gap-x-8 gap-y-4", cols, className)}>
      {items.map((it, i) => (
        <KeyValue key={i} label={it.label} className={it.wide ? "sm:col-span-full" : undefined}>
          {it.value}
        </KeyValue>
      ))}
    </dl>
  );
}

export function KeyValue({ label, children, className }: { label: React.ReactNode; children?: React.ReactNode; className?: string }) {
  const empty = children === null || children === undefined || children === "" || children === false;
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="text-label text-muted">{label}</dt>
      <dd className="mt-0.5 break-words text-body text-ink">{empty ? <span className="text-faint">&mdash;</span> : children}</dd>
    </div>
  );
}
