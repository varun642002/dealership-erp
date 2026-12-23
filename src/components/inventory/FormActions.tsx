import { cn } from "@/lib/cn";

/**
 * Action row for forms. "page" floats at the bottom of the viewport while the form is on screen,
 * "modal" sticks to the bottom of a Modal body, "inline" is a plain right-aligned row.
 */
export function FormActions({ variant = "inline", children }: { variant?: "page" | "modal" | "inline"; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-end gap-2",
        variant === "page" && "sticky bottom-3 z-10 rounded-xl border border-line bg-surface/95 px-4 py-3 shadow-md backdrop-blur",
        variant === "modal" && "sticky bottom-0 -mx-5 -mb-5 mt-6 border-t border-line-soft bg-surface px-5 py-3",
      )}
    >
      {children}
    </div>
  );
}
