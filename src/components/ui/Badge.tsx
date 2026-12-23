import { cn } from "@/lib/cn";

/** Legacy names (gray/green/...) and semantic names (neutral/success/...) are interchangeable. */
export type Tone = "gray" | "green" | "red" | "amber" | "blue" | "earth" | "neutral" | "success" | "danger" | "warning" | "info";

type Canon = "neutral" | "success" | "danger" | "warning" | "info" | "earth";
const canon: Record<Tone, Canon> = {
  gray: "neutral",
  green: "success",
  red: "danger",
  amber: "warning",
  blue: "info",
  earth: "earth",
  neutral: "neutral",
  success: "success",
  danger: "danger",
  warning: "warning",
  info: "info",
};

export const toneSoft: Record<Canon, string> = {
  neutral: "bg-neutral-soft text-neutral-ink",
  success: "bg-success-soft text-success-ink",
  danger: "bg-danger-soft text-danger-ink",
  warning: "bg-warning-soft text-warning-ink",
  info: "bg-info-soft text-info-ink",
  earth: "bg-earth-soft text-earth-ink",
};
export const toneDot: Record<Canon, string> = {
  neutral: "bg-neutral",
  success: "bg-success",
  danger: "bg-danger",
  warning: "bg-warning",
  info: "bg-info",
  earth: "bg-earth",
};
export const toneSolid: Record<Canon, string> = {
  neutral: "bg-neutral text-white",
  success: "bg-success text-white",
  danger: "bg-danger text-white",
  warning: "bg-warning text-white",
  info: "bg-info text-white",
  earth: "bg-earth text-white",
};

export function canonTone(tone: Tone): Canon {
  return canon[tone];
}

export function Badge({
  tone = "gray",
  dot = true,
  size = "md",
  className,
  children,
}: {
  tone?: Tone;
  /** leading status dot (default on) */
  dot?: boolean;
  size?: "sm" | "md";
  className?: string;
  children: React.ReactNode;
}) {
  const t = canon[tone];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full font-medium whitespace-nowrap",
        size === "sm" ? "px-1.5 py-px text-[11px] leading-4" : "px-2 py-0.5 text-label",
        toneSoft[t],
        className,
      )}
    >
      {dot && <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", toneDot[t])} />}
      {children}
    </span>
  );
}
