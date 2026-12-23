"use client";

import { useId, useState } from "react";
import { cn } from "@/lib/cn";

const TICK = { fontSize: 11, fill: "#8a9186", fontVariantNumeric: "tabular-nums" } as const;

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / exp;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nice * exp;
}
const fmt = (v: number) => (Math.abs(v) >= 100 ? String(Math.round(v)) : String(Math.round(v * 10) / 10));

/** Smooth area chart with gradient fill and a hover readout. `tips[i]` is the pre-formatted value shown for label i. */
export function AreaChart({
  labels,
  values,
  tips,
  ariaLabel,
  height = 280,
  color = "#127a4b",
  unit = "L",
  className,
}: {
  labels: string[];
  values: number[];
  tips: string[];
  ariaLabel: string;
  height?: number;
  color?: string;
  /** appended to axis ticks, e.g. "L" for lakh */
  unit?: string;
  className?: string;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const [active, setActive] = useState<number | null>(null);
  const n = labels.length;
  if (n === 0) return null;

  const W = 800;
  const H = height;
  const ml = 46;
  const mr = 16;
  const mt = 16;
  const mb = 34;
  const pw = W - ml - mr;
  const ph = H - mt - mb;
  const yMax = niceMax(Math.max(...values, 0) * 1.1);
  const x = (i: number) => ml + (n === 1 ? pw / 2 : (i * pw) / (n - 1));
  const y = (v: number) => mt + ph - (Math.max(0, v) / yMax) * ph;

  // Catmull-Rom to Bezier for a gently smoothed line
  const pts = values.map((v, i) => [x(i), y(v)] as const);
  let line = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = Math.min(mt + ph, Math.max(mt, p1[1] + (p2[1] - p0[1]) / 6));
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = Math.min(mt + ph, Math.max(mt, p2[1] - (p3[1] - p1[1]) / 6));
    line += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  const area = `${line} L${x(n - 1).toFixed(1)},${mt + ph} L${x(0).toFixed(1)},${mt + ph} Z`;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * yMax);
  const every = Math.max(1, Math.ceil(n / 12));

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round(((px - ml) / pw) * (n - 1));
    setActive(Math.min(n - 1, Math.max(0, i)));
  };

  const a = active;
  const leftPct = a === null ? 0 : (x(a) / W) * 100;
  const topPct = a === null ? 0 : (y(values[a]) / H) * 100;
  const flip = leftPct > 72;

  return (
    <div className={cn("relative", className)}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={ariaLabel}
        className="h-auto w-full touch-pan-y"
        onPointerMove={onMove}
        onPointerLeave={() => setActive(null)}
      >
        <defs>
          <linearGradient id={`${uid}-fill`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.28" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t, i) => (
          <g key={t}>
            <line x1={ml} x2={W - mr} y1={y(t)} y2={y(t)} stroke={i === 0 ? "#dfe2da" : "#eceee8"} strokeDasharray={i === 0 ? undefined : "3 4"} />
            <text x={ml - 8} y={y(t) + 4} textAnchor="end" style={TICK}>
              {fmt(t)}
              {t > 0 ? unit : ""}
            </text>
          </g>
        ))}
        {labels.map((l, i) =>
          i % every === 0 || i === n - 1 ? (
            <text key={i} x={x(i)} y={H - mb + 19} textAnchor="middle" style={{ ...TICK, fill: a === i ? "#0e4e33" : "#8a9186", fontWeight: a === i ? 600 : 400 }}>
              {l}
            </text>
          ) : null,
        )}
        <path d={area} fill={`url(#${uid}-fill)`} />
        <path d={line} fill="none" stroke={color} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
        {a !== null && (
          <g>
            <line x1={x(a)} x2={x(a)} y1={mt} y2={mt + ph} stroke="#c4cabd" strokeDasharray="3 3" />
            <circle cx={x(a)} cy={y(values[a])} r={9} fill={color} opacity={0.15} />
            <circle cx={x(a)} cy={y(values[a])} r={4.5} fill="#fff" stroke={color} strokeWidth={2.5} />
          </g>
        )}
        {a === null && <circle cx={x(n - 1)} cy={y(values[n - 1])} r={4} fill="#fff" stroke={color} strokeWidth={2.5} />}
      </svg>
      {a !== null && (
        <div
          role="status"
          className="pointer-events-none absolute z-10 whitespace-nowrap rounded-lg bg-ink-800 px-2.5 py-1.5 text-white shadow-lg"
          style={{ left: `${leftPct}%`, top: `${topPct}%`, transform: `translate(${flip ? "calc(-100% - 14px)" : "14px"}, -120%)` }}
        >
          <p className="text-[11px] leading-tight text-white/60">{labels[a]}</p>
          <p className="text-body font-semibold leading-tight tabular-nums">{tips[a]}</p>
        </div>
      )}
    </div>
  );
}
