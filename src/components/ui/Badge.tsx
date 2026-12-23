import { cn } from "@/lib/cn";

export type Tone = "gray" | "green" | "red" | "amber" | "blue" | "earth";
const tones: Record<Tone, string> = {
  gray: "bg-stone-100 text-stone-700",
  green: "bg-brand-100 text-brand-800",
  red: "bg-red-100 text-red-700",
  amber: "bg-amber-100 text-amber-800",
  blue: "bg-sky-100 text-sky-800",
  earth: "bg-earth-100 text-earth-700",
};

export function Badge({ tone = "gray", className, children }: { tone?: Tone; className?: string; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", tones[tone], className)}>
      {children}
    </span>
  );
}
