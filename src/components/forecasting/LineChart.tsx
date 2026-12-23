/** Dependency-free SVG line chart (server component). Gaps (null) break the line. Hover a column for a guide + native tooltip. */
import { useId } from "react";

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
  ma: "#8a9186",
  ses: "#2a8b98",
  holt_winters: "#127a4b",
  arima: "#d9930d",
  sarima: "#d64557",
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

const TICK = { fontSize: 11, fill: "#8a9186", fontVariantNumeric: "tabular-nums" } as const;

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
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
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

  /** Closed area under each continuous run of the series (used for the soft gradient fill). */
  const areaPath = (vals: (number | null)[]) => {
    const runs: number[][] = [];
    let cur: number[] = [];
    vals.forEach((v, i) => {
      if (v === null || !Number.isFinite(v)) {
        if (cur.length) runs.push(cur);
        cur = [];
      } else cur.push(i);
    });
    if (cur.length) runs.push(cur);
    return runs
      .filter((r) => r.length > 1)
      .map((r) => `M${x(r[0]).toFixed(1)},${(mt + ph).toFixed(1)} ` + r.map((i) => `L${x(i).toFixed(1)},${y(vals[i] as number).toFixed(1)}`).join(" ") + ` L${x(r[r.length - 1]).toFixed(1)},${(mt + ph).toFixed(1)} Z`)
      .join(" ");
  };
  const first = series[0];
  const withArea = !!first && !first.dashed && series.length <= 2;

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
  const colW = n === 1 ? pw : pw / (n - 1);

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel} className="h-auto w-full overflow-visible">
        <defs>
          {withArea && (
            <linearGradient id={`${uid}-area`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={first.color} stopOpacity="0.2" />
              <stop offset="100%" stopColor={first.color} stopOpacity="0" />
            </linearGradient>
          )}
        </defs>
        {ticks.map((t, i) => (
          <g key={t}>
            <line x1={ml} x2={W - mr} y1={y(t)} y2={y(t)} stroke={i === 0 ? "#dfe2da" : "#eceee8"} strokeWidth={1} strokeDasharray={i === 0 ? undefined : "3 4"} />
            <text x={ml - 8} y={y(t) + 4} textAnchor="end" style={TICK}>
              {fmt(t)}
            </text>
          </g>
        ))}
        {labels.map((l, i) =>
          i % every === 0 || i === n - 1 ? (
            <text key={i} x={x(i)} y={H - mb + 18} textAnchor="middle" style={TICK}>
              {l}
            </text>
          ) : null,
        )}
        {forecastFrom !== undefined && forecastFrom > 0 && forecastFrom < n && (
          <g>
            <rect x={x(forecastFrom - 0.5)} y={mt} width={W - mr - x(forecastFrom - 0.5)} height={ph} fill="#faf6ee" opacity={0.9} rx={6} />
            <line x1={x(forecastFrom - 0.5)} x2={x(forecastFrom - 0.5)} y1={mt} y2={mt + ph} stroke="#d4d8cf" strokeDasharray="4 3" />
            <text x={x(forecastFrom - 0.5) + 8} y={mt + 14} fontSize={11} fontWeight={500} fill="#a8793f">
              forecast
            </text>
          </g>
        )}
        {bandPath && <path d={bandPath} fill={band!.color} opacity={0.16} />}
        {withArea && <path d={areaPath(first.values)} fill={`url(#${uid}-area)`} />}
        {series.map((s) => (
          <g key={s.name}>
            <path
              d={path(s.values)}
              fill="none"
              stroke={s.color}
              strokeWidth={s.width ?? 2.25}
              strokeDasharray={s.dashed ? "6 4" : undefined}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {s.markers &&
              s.values.map((v, i) =>
                v === null ? null : <circle key={i} cx={x(i)} cy={y(v)} r={3.5} fill="#fff" stroke={s.color} strokeWidth={2} />,
              )}
          </g>
        ))}
        {labels.map((l, i) => (
          <g key={`col-${i}`} className="chart-col">
            <line className="chart-guide" x1={x(i)} x2={x(i)} y1={mt} y2={mt + ph} stroke="#c4cabd" strokeWidth={1} />
            {series.map((s) => {
              const v = s.values[i];
              return v === null || v === undefined || !Number.isFinite(v) ? null : (
                <circle key={s.name} className="chart-guide" cx={x(i)} cy={y(v)} r={4.5} fill="#fff" stroke={s.color} strokeWidth={2.25} />
              );
            })}
            <rect x={x(i) - colW / 2} y={mt} width={colW} height={ph} fill="transparent">
              <title>{`${l}\n` + series.map((s) => `${s.name}: ${s.values[i] === null || s.values[i] === undefined ? "-" : fmt(s.values[i] as number)}`).join("\n")}</title>
            </rect>
          </g>
        ))}
      </svg>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-small text-stone-600">
        {series.map((s) => (
          <li key={s.name} className="flex items-center gap-2">
            <span
              className="inline-block w-5 rounded-full"
              style={{ background: s.dashed ? `repeating-linear-gradient(90deg, ${s.color} 0 5px, transparent 5px 8px)` : s.color, height: 3 }}
            />
            {s.name}
          </li>
        ))}
        {band && (
          <li className="flex items-center gap-2">
            <span className="inline-block h-3 w-5 rounded-sm" style={{ background: band.color, opacity: 0.3 }} />
            {band.label}
          </li>
        )}
      </ul>
    </div>
  );
}
