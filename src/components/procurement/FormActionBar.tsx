import { cn } from "@/lib/cn";

/** Sticky bottom bar for full-page forms. Place it as the last child of the <form>; `width` should match the form column. */
export function FormActionBar({ children, width = "max-w-3xl", note }: { children: React.ReactNode; width?: string; note?: React.ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 -mx-4 mt-6 border-t border-line bg-canvas/90 px-4 py-3 backdrop-blur sm:-mx-8 sm:px-8">
      <div className={cn("flex flex-wrap items-center justify-end gap-2", width)}>
        {note && <div className="mr-auto min-w-0 text-small text-muted">{note}</div>}
        {children}
      </div>
    </div>
  );
}
