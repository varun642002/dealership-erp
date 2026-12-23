/** Horizontal bar list (server component, no libraries): label, bar, value text. */
export type HBarItem = { label: string; value: number; text: string; hint?: string };

export function HBarList({ items, color = "#127a4b", empty = "No data yet." }: { items: HBarItem[]; color?: string; empty?: string }) {
  if (items.length === 0) return <p className="py-8 text-center text-body text-muted">{empty}</p>;
  const max = Math.max(...items.map((i) => i.value), 1);
  return (
    <ul className="space-y-3.5">
      {items.map((i) => (
        <li key={i.label}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3 text-body">
            <span className="min-w-0 truncate text-stone-700" title={i.label}>
              {i.label}
              {i.hint && <span className="ml-2 text-label text-faint">{i.hint}</span>}
            </span>
            <span className="shrink-0 font-semibold tabular-nums text-ink">{i.text}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-stone-100">
            <div
              className="h-full rounded-full"
              style={{ width: `${Math.max(2, (Math.max(i.value, 0) / max) * 100)}%`, background: `linear-gradient(90deg, ${color}, ${color}cc)` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
