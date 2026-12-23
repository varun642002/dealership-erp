/** Dependency-free SVG line chart (server component). Gaps (null) break the line. */

export type ChartSeries = {
  name: string;
  color: string;
  values: (number | null)[];
  dashed?: boolean;
  markers?: boolean;
  width?: number;
};

export type ChartBand = { lower: (number | null)[]; upper: (number | null)[]; color: string; label: string };

export const MODEL_COLORS: Record<string, string> = {
  ma: "#78716c",
  ses: "#0284c7",
  holt_winters: "#7c3aed",
  arima: "#d97706",
  sarima: "#dc2626",
};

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

export function LineChart({
  labels,
  series,
  band,
  height = 300,
  ariaLabel,
  forecastFrom,
}: {
  labels: string[];
  series: ChartSeries[];
  band?: ChartBand;
  height?: number;
  ariaLabel: string;
  /** index of the first forecast point: draws a divider and a "forecast" caption */
  forecastFrom?: number;
}) {
  const W = 800;
  const H = height;
  const ml = 46;
  const mr = 14;
  const mt = 14;
  const mb = 38;
  const pw = W - ml - mr;
  const ph = H - mt - mb;
  const n = labels.length;
  if (n === 0) return null;

  const all: number[] = [];
  for (const s of series) for (const v of s.values) if (v !== null && Number.isFinite(v)) all.push(v);
  if (band) for (const v of band.upper) if (v !== null && Number.isFinite(v)) all.push(v);
  const yMax = niceMax(Math.max(...all, 1) * 1.05);
  const x = (i: number) => ml + (n === 1 ? pw / 2 : (i * pw) / (n - 1));
  const y = (v: number) => mt + ph - (Math.max(0, v) / yMax) * ph;

  const path = (vals: (number | null)[]) => {
    let d = "";
    let pen = false;
    vals.forEach((v, i) => {
      if (v === null || !Number.isFinite(v)) {
        pen = false;
        return;
      }
      d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)} `;
      pen = true;
    });
    return d.trim();
  };

  let bandPath = "";
  if (band) {
    const idx = band.upper.map((_, i) => i).filter((i) => band.upper[i] !== null && band.lower[i] !== null);
    if (idx.length) {
      bandPath =
        idx.map((i, k) => `${k ? "L" : "M"}${x(i).toFixed(1)},${y(band.upper[i] as number).toFixed(1)}`).join(" ") +
        " " +
        [...idx].reverse().map((i) => `L${x(i).toFixed(1)},${y(band.lower[i] as number).toFixed(1)}`).join(" ") +
        " Z";
    }
  }

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * yMax);
  const every = Math.max(1, Math.ceil(n / 12));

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
        {labels.map((l, i) =>
          i % every === 0 || i === n - 1 ? (
            <text key={i} x={x(i)} y={H - mb + 16} textAnchor="middle" fontSize={11} fill="#78716c">
              {l}
            </text>
          ) : null,
        )}
        {forecastFrom !== undefined && forecastFrom > 0 && forecastFrom < n && (
          <g>
            <rect x={x(forecastFrom - 0.5)} y={mt} width={W - mr - x(forecastFrom - 0.5)} height={ph} fill="#faf6f0" opacity={0.8} />
            <line x1={x(forecastFrom - 0.5)} x2={x(forecastFrom - 0.5)} y1={mt} y2={mt + ph} stroke="#d6d3d1" strokeDasharray="4 3" />
            <text x={x(forecastFrom - 0.5) + 6} y={mt + 12} fontSize={11} fill="#a8793f">
              forecast
            </text>
          </g>
        )}
        {bandPath && <path d={bandPath} fill={band!.color} opacity={0.18} />}
        {series.map((s) => (
          <g key={s.name}>
            <path
              d={path(s.values)}
              fill="none"
              stroke={s.color}
              strokeWidth={s.width ?? 2}
              strokeDasharray={s.dashed ? "6 4" : undefined}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {s.markers &&
              s.values.map((v, i) =>
                v === null ? null : (
                  <circle key={i} cx={x(i)} cy={y(v)} r={3.5} fill="#fff" stroke={s.color} strokeWidth={2}>
                    <title>{`${s.name} ${labels[i]}: ${fmt(v)}`}</title>
                  </circle>
                ),
              )}
          </g>
        ))}
      </svg>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
        {series.map((s) => (
          <li key={s.name} className="flex items-center gap-1.5">
            <span
              className="inline-block h-0.5 w-5"
              style={{ background: s.dashed ? `repeating-linear-gradient(90deg, ${s.color} 0 5px, transparent 5px 8px)` : s.color, height: 3 }}
            />
            {s.name}
          </li>
        ))}
        {band && (
          <li className="flex items-center gap-1.5">
            <span className="inline-block h-3 w-5 rounded-sm" style={{ background: band.color, opacity: 0.3 }} />
            {band.label}
          </li>
        )}
      </ul>
    </div>
  );
}
