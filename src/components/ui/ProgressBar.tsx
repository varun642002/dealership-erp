import { cn } from "@/lib/cn";
import { toneDot, canonTone, type Tone } from "./Badge";

export function ProgressBar({
  value,
  max = 100,
  tone = "success",
  size = "md",
  label,
  className,
}: {
  value: number;
  max?: number;
  tone?: Tone;
  size?: "sm" | "md";
  /** accessible name */
  label?: string;
  className?: string;
}) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.round(value)}
      className={cn("w-full overflow-hidden rounded-full bg-stone-100", size === "sm" ? "h-1.5" : "h-2", className)}
    >
      <div className={cn("h-full rounded-full transition-[width] duration-500", toneDot[canonTone(tone)])} style={{ width: `${pct}%` }} />
    </div>
  );
}
