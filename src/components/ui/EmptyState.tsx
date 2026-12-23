import { cn } from "@/lib/cn";

/** Soft tinted circle with a stylised empty tray. Pass `icon` to replace the drawing. */
function Illustration() {
  return (
    <svg viewBox="0 0 96 96" className="size-full" fill="none" aria-hidden>
      <circle cx="48" cy="48" r="46" className="fill-brand-50" />
      <circle cx="48" cy="48" r="34" className="fill-brand-100/70" />
      <path d="M26 52 33 38a4 4 0 0 1 3.6-2.2h22.8A4 4 0 0 1 63 38l7 14v12a4 4 0 0 1-4 4H30a4 4 0 0 1-4-4V52Z" className="fill-white stroke-brand-600" strokeWidth="2" strokeLinejoin="round" />
      <path d="M26 52h12a3 3 0 0 1 3 3 7 7 0 0 0 14 0 3 3 0 0 1 3-3h12" className="stroke-brand-600" strokeWidth="2" strokeLinejoin="round" />
      <path d="M48 22v7M38 25l3 5M58 25l-3 5" className="stroke-brand-400" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  children,
  action,
  compact = false,
  className,
}: {
  /** lucide element shown in a tinted circle instead of the drawing */
  icon?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  /** extra content under the description */
  children?: React.ReactNode;
  action?: React.ReactNode;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center text-center", compact ? "px-4 py-8" : "px-6 py-14", className)}>
      {icon ? (
        <span className={cn("flex items-center justify-center rounded-full bg-brand-50 text-brand-600 ring-8 ring-brand-50/60 [&_svg]:size-5", compact ? "size-11" : "size-14 [&_svg]:size-6")}>{icon}</span>
      ) : (
        <span className={compact ? "size-16" : "size-24"}>
          <Illustration />
        </span>
      )}
      <p className={cn("font-semibold text-ink", compact ? "mt-3 text-body" : "mt-4 text-section")}>{title}</p>
      {description && <p className="mt-1 max-w-sm text-body text-muted">{description}</p>}
      {children}
      {action && <div className="mt-5 flex flex-wrap items-center justify-center gap-2">{action}</div>}
    </div>
  );
}
