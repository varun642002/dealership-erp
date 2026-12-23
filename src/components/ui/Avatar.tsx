import { cn } from "@/lib/cn";

const TINTS = [
  "bg-brand-100 text-brand-800",
  "bg-info-soft text-info-ink",
  "bg-earth-soft text-earth-ink",
  "bg-warning-soft text-warning-ink",
  "bg-danger-soft text-danger-ink",
  "bg-neutral-soft text-neutral-ink",
];

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0][0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1][0] ?? "") : "";
  return (first + last).toUpperCase();
}

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

const sizes = { xs: "size-6 text-[10px] rounded-md", sm: "size-8 text-label rounded-[10px]", md: "size-9 text-body rounded-[11px]", lg: "size-12 text-section rounded-[14px]" };

/** Initials in a squircle; the tint is derived from the name so it is stable. */
export function Avatar({ name, size = "md", className }: { name: string; size?: keyof typeof sizes; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-flex shrink-0 items-center justify-center font-semibold", sizes[size], TINTS[hash(name) % TINTS.length], className)}
    >
      {initialsOf(name)}
    </span>
  );
}
