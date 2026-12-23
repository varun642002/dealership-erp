/** Dependency-free SVG bar chart (server component). Rounded bars with a soft gradient; hover brightens a bar. */
import { useId } from "react";

export type Bar = { label: string; value: number; color?: string; highlight?: boolean; title?: string };

/** Optional background band behind bars `from`..`to` (inclusive indexes), e.g. a season. */
export type BarShade = { from: number; to: number; color: string; label?: string };

const DEFAULT_COLOR = "#127a4b";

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

/** Bar with only the top corners rounded. */
function barPath(x: number, top: number, w: number, bottom: number, r: number): string {
  const h = bottom - top;
  if (h <= 0) return "";
  const rr = Math.min(r, h, w / 2);
  return `M${x},${bottom} V${top + rr} Q${x},${top} ${x + rr},${top} H${x + w - rr} Q${x + w},${top} ${x + w},${top + rr} V${bottom} Z`;
}

const TICK = { fontSize: 11, fill: "#8a9186", fontVariantNumeric: "tabular-nums" } as const;

export function BarChart({
  bars,
  height = 240,
  ariaLabel,
  legend,
  shade,
}: {
  bars: Bar[];
  height?: number;
  ariaLabel: string;
  legend?: { label: string; color: string }[];
  shade?: BarShade[];
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const W = 720;
  const H = height;
  const ml = 44;
  const mr = 10;
  const mt = 20;
  const mb = 34;
  const pw = W - ml - mr;
  const ph = H - mt - mb;
  const n = bars.length;
  if (n === 0) return null;
  const yMax = niceMax(Math.max(...bars.map((b) => b.value), 0) * 1.1);
  const slot = pw / n;
  const bw = Math.min(44, slot * 0.62);
  const y = (v: number) => mt + ph - (Math.max(0, v) / yMax) * ph;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * yMax);
  const colors = Array.from(new Set(bars.map((b) => b.color ?? DEFAULT_COLOR)));
  const gid = (c: string) => `${uid}-g${colors.indexOf(c)}`;
  const anyHighlight = bars.some((b) => b.highlight);

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel} className="h-auto w-full">
        <defs>
          {colors.map((c) => (
            <linearGradient key={c} id={gid(c)} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={c} stopOpacity="1" />
              <stop offset="100%" stopColor={c} stopOpacity="0.72" />
            </linearGradient>
          ))}
        </defs>
        {ticks.map((t, i) => (
          <g key={t}>
            <line x1={ml} x2={W - mr} y1={y(t)} y2={y(t)} stroke={i === 0 ? "#dfe2da" : "#eceee8"} strokeWidth={1} strokeDasharray={i === 0 ? undefined : "3 4"} />
            <text x={ml - 8} y={y(t) + 4} textAnchor="end" style={TICK}>
              {fmt(t)}
            </text>
          </g>
        ))}
        {shade?.map((s, i) => (
          <g key={`shade-${i}`}>
            <rect x={ml + slot * s.from + 2} y={mt - 14} width={Math.max(0, slot * (s.to - s.from + 1) - 4)} height={ph + 14} rx={6} fill={s.color} opacity={0.09} />
            {s.label && (
              <text x={ml + slot * s.from + 8} y={mt - 3} fontSize={10} fontWeight={600} fill={s.color} style={{ letterSpacing: "0.02em" }}>
                {s.label}
              </text>
            )}
          </g>
        ))}
        {bars.map((b, i) => {
          const cx = ml + slot * i + slot / 2;
          const top = y(b.value);
          const color = b.color ?? DEFAULT_COLOR;
          const dim = anyHighlight && !b.highlight;
          return (
            <g key={b.label}>
              <path className="chart-bar" d={barPath(cx - bw / 2, top, bw, mt + ph, 7)} fill={`url(#${gid(color)})`} opacity={dim ? 0.55 : 1}>
                <title>{b.title ?? `${b.label}: ${fmt(b.value)}`}</title>
              </path>
              <text x={cx} y={top - 6} textAnchor="middle" fontSize={11} fontWeight={b.highlight ? 600 : 500} fill={b.highlight ? "#0e4e33" : "#50584d"} style={{ fontVariantNumeric: "tabular-nums" }}>
                {fmt(b.value)}
              </text>
              <text x={cx} y={H - mb + 18} textAnchor="middle" style={{ ...TICK, fill: b.highlight ? "#0e4e33" : "#8a9186", fontWeight: b.highlight ? 600 : 400 }}>
                {b.label}
              </text>
            </g>
          );
        })}
      </svg>
      {legend && (
        <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-small text-stone-600">
          {legend.map((l) => (
            <li key={l.label} className="flex items-center gap-2">
              <span className="inline-block size-2.5 rounded-[3px]" style={{ background: l.color }} />
              {l.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
