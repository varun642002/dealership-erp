/** Dependency-free SVG bar chart (server component). */

export type Bar = { label: string; value: number; color?: string; highlight?: boolean; title?: string };

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / exp;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nice * exp;
}

function fmt(v: number): string {
  return Math.abs(v) >= 100 ? String(Math.round(v)) : String(Math.round(v * 10) / 10);
}

export function BarChart({
  bars,
  height = 240,
  ariaLabel,
  legend,
}: {
  bars: Bar[];
  height?: number;
  ariaLabel: string;
  legend?: { label: string; color: string }[];
}) {
  const W = 720;
  const H = height;
  const ml = 44;
  const mr = 10;
  const mt = 18;
  const mb = 34;
  const pw = W - ml - mr;
  const ph = H - mt - mb;
  const n = bars.length;
  if (n === 0) return null;
  const yMax = niceMax(Math.max(...bars.map((b) => b.value), 0) * 1.1);
  const slot = pw / n;
  const bw = Math.min(46, slot * 0.66);
  const y = (v: number) => mt + ph - (Math.max(0, v) / yMax) * ph;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * yMax);

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel} className="h-auto w-full">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={ml} x2={W - mr} y1={y(t)} y2={y(t)} stroke="#e7e5e4" strokeWidth={1} />
            <text x={ml - 6} y={y(t) + 4} textAnchor="end" fontSize={11} fill="#78716c">
              {fmt(t)}
            </text>
          </g>
        ))}
        {bars.map((b, i) => {
          const cx = ml + slot * i + slot / 2;
          const top = y(b.value);
          return (
            <g key={b.label}>
              <rect
                x={cx - bw / 2}
                y={top}
                width={bw}
                height={Math.max(0, mt + ph - top)}
                rx={3}
                fill={b.color ?? "#478a38"}
                stroke={b.highlight ? "#1f3c1e" : undefined}
                strokeWidth={b.highlight ? 2 : 0}
              >
                <title>{b.title ?? `${b.label}: ${fmt(b.value)}`}</title>
              </rect>
              <text x={cx} y={top - 4} textAnchor="middle" fontSize={11} fill="#44403c">
                {fmt(b.value)}
              </text>
              <text x={cx} y={H - mb + 16} textAnchor="middle" fontSize={11} fill="#78716c">
                {b.label}
              </text>
            </g>
          );
        })}
      </svg>
      {legend && (
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
          {legend.map((l) => (
            <li key={l.label} className="flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded-sm" style={{ background: l.color }} />
              {l.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
