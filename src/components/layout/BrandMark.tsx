import { Tractor } from "lucide-react";
import { cn } from "@/lib/cn";

export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-gradient-to-br from-brand-400 to-brand-700 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.25),0_4px_10px_-2px_rgb(0_0_0/0.35)]",
        className,
      )}
    >
      <Tractor size={19} strokeWidth={1.85} />
    </span>
  );
}
