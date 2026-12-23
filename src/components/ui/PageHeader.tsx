import Link from "next/link";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";

export type Crumb = { label: string; href?: string };

export function PageHeader({
  title,
  description,
  actions,
  breadcrumbs,
  backHref,
  backLabel = "Back",
  badges,
  icon,
  tabs,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  /** optional in-page crumbs (the top bar already shows module > page) */
  breadcrumbs?: Crumb[];
  /** shows a "< Back" link above the title */
  backHref?: string;
  backLabel?: string;
  /** status badges shown next to the title */
  badges?: React.ReactNode;
  /** lucide element shown in a tinted squircle before the title */
  icon?: React.ReactNode;
  /** a <Tabs/> element rendered under the header */
  tabs?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-6", className)}>
      {backHref && (
        <Link href={backHref} className="mb-2 inline-flex items-center gap-1 text-small font-medium text-muted transition-colors hover:text-brand-700">
          <ArrowLeft size={14} /> {backLabel}
        </Link>
      )}
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav aria-label="Breadcrumb" className="mb-1.5 flex flex-wrap items-center gap-1 text-small text-muted">
          {breadcrumbs.map((c, i) => (
            <span key={i} className="flex items-center gap-1">
              {i > 0 && <ChevronRight size={12} className="text-faint" />}
              {c.href ? (
                <Link href={c.href} className="hover:text-brand-700">
                  {c.label}
                </Link>
              ) : (
                <span className="text-stone-700">{c.label}</span>
              )}
            </span>
          ))}
        </nav>
      )}
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="flex min-w-0 items-start gap-3.5">
          {icon && <span className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-brand-100 [&_svg]:size-5">{icon}</span>}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="text-xl font-semibold tracking-tight text-ink text-balance sm:text-title">{title}</h1>
              {badges}
            </div>
            {description && <p className="mt-1 max-w-3xl text-body text-muted">{description}</p>}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {tabs && <div className="mt-5">{tabs}</div>}
    </div>
  );
}
