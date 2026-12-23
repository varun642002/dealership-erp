import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { cn } from "@/lib/cn";
import { toneSoft, canonTone, type Tone } from "./Badge";

/** Percent change chip. `inverse` flips the colour logic (e.g. expenses going up is bad). */
export function DeltaChip({ pct, inverse = false, suffix, className }: { pct: number | null | undefined; inverse?: boolean; suffix?: string; className?: string }) {
  if (pct === null || pct === undefined || !Number.isFinite(pct)) {
    return <span className={cn("text-label text-faint", className)}>no prior data</span>;
  }
  const flat = Math.abs(pct) < 0.05;
  const up = pct > 0;
  const good = inverse ? !up : up;
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-label font-medium tabular-nums",
        flat ? "bg-neutral-soft text-neutral-ink" : good ? "bg-success-soft text-success-ink" : "bg-danger-soft text-danger-ink",
        className,
      )}
    >
      <Icon size={12} strokeWidth={2.25} aria-hidden />
      {Math.abs(pct).toFixed(1)}%{suffix ? ` ${suffix}` : ""}
    </span>
  );
}

/** Tiny dependency-free trend line. Pass at least 2 values. */
export function Sparkline({ values, tone = "success", className }: { values: number[]; tone?: Tone; className?: string }) {
  if (values.length < 2) return null;
  const w = 88;
  const h = 28;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - 3 - ((v - min) / span) * (h - 6)] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = `${line} L${w},${h} L0,${h} Z`;
  const color = { success: "#127a4b", info: "#2a8b98", warning: "#d9930d", danger: "#d64557", neutral: "#8a9186", earth: "#b98746" }[canonTone(tone)];
  const id = `spark-${values.length}-${Math.round(values.reduce((a, b) => a + b, 0)) % 9973}`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={cn("h-7 w-[88px]", className)} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.22" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  iconTone = "success",
  delta,
  deltaInverse,
  deltaSuffix,
  sparkline,
  href,
  className,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  hint?: React.ReactNode;
  /** lucide element shown in a tinted squircle, e.g. <Wallet size={18} /> */
  icon?: React.ReactNode;
  iconTone?: Tone;
  /** percent change; shows an up/down chip. Pass null for "no prior data" */
  delta?: number | null;
  deltaInverse?: boolean;
  deltaSuffix?: string;
  /** trend values, drawn bottom right */
  sparkline?: number[];
  /** makes the whole card a link */
  href?: string;
  className?: string;
}) {
  const body = (
    <div
      className={cn(
        "flex h-full flex-col rounded-xl border border-line bg-surface p-4 shadow-sm",
        href && "transition-[box-shadow,transform,border-color] duration-200 hover:-translate-y-px hover:border-line-strong hover:shadow-md",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-small font-medium leading-snug text-muted">{label}</p>
        {icon && <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-[10px] [&_svg]:size-[17px]", toneSoft[canonTone(iconTone)])}>{icon}</span>}
      </div>
      <div className="mt-2 flex items-end justify-between gap-2">
        <p className="min-w-0 truncate text-kpi tnum text-ink">{value}</p>
        {sparkline && <Sparkline values={sparkline} tone={delta !== undefined && delta !== null && delta < 0 ? "danger" : iconTone} className="-mb-0.5 hidden sm:block" />}
      </div>
      {(delta !== undefined || hint) && (
        <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-small text-muted">
          {delta !== undefined && <DeltaChip pct={delta} inverse={deltaInverse} suffix={deltaSuffix} />}
          {hint && <span className="min-w-0">{hint}</span>}
        </div>
      )}
    </div>
  );
  return href ? (
    <Link href={href} prefetch={false} className="block h-full rounded-xl focus-visible:outline-offset-0">
      {body}
    </Link>
  ) : (
    body
  );
}
