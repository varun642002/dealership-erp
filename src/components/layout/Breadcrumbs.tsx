import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { Crumb } from "./nav";

export function Breadcrumbs({ crumbs }: { crumbs: Crumb[] }) {
  if (crumbs.length === 0) return null;
  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1 text-body">
        {crumbs.map((c, i) => {
          const last = i === crumbs.length - 1;
          return (
            <li key={i} className={`flex min-w-0 items-center gap-1 ${last ? "" : "hidden sm:flex"}`}>
              {i > 0 && <ChevronRight size={14} className="hidden shrink-0 text-stone-300 sm:block" aria-hidden />}
              {c.href && !last ? (
                <Link href={c.href} className="truncate rounded text-muted transition-colors hover:text-brand-700">
                  {c.label}
                </Link>
              ) : (
                <span aria-current={last ? "page" : undefined} className={`truncate ${last ? "font-medium text-ink" : "text-muted"}`}>
                  {c.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
