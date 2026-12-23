/** Horizontal bar list (server component, no libraries): label, bar, value text. */
export type HBarItem = { label: string; value: number; text: string; hint?: string };

export function HBarList({ items, color = "#478a38", empty = "No data yet." }: { items: HBarItem[]; color?: string; empty?: string }) {
  if (items.length === 0) return <p className="py-6 text-center text-sm text-stone-500">{empty}</p>;
  const max = Math.max(...items.map((i) => i.value), 1);
  return (
    <ul className="space-y-2.5">
      {items.map((i) => (
        <li key={i.label}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate text-stone-700" title={i.label}>
              {i.label}
              {i.hint && <span className="ml-1.5 text-xs text-stone-400">{i.hint}</span>}
            </span>
            <span className="shrink-0 font-medium tabular-nums text-stone-900">{i.text}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-stone-100">
            <div className="h-full rounded-full" style={{ width: `${Math.max(2, (Math.max(i.value, 0) / max) * 100)}%`, background: color }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
