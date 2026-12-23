import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { buttonClass } from "./Button";
import { cn } from "@/lib/cn";

/** Server-rendered pagination footer for filter forms that use GET params. Put it in TableCard `footer`. */
export function Pagination({
  basePath,
  params,
  page,
  pageSize,
  total,
  noun,
  className,
}: {
  basePath: string;
  params: Record<string, string | undefined>;
  page: number;
  pageSize: number;
  total: number;
  /** e.g. "invoices": shows "1-20 of 85 invoices" */
  noun?: string;
  className?: string;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const href = (p: number) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) sp.set(k, v);
    if (p > 1) sp.set("page", String(p));
    const qs = sp.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-2 border-t border-line-soft px-4 py-3 text-small text-muted", className)}>
      <span className="tnum">
        {from}-{to} of {total}
        {noun ? ` ${noun}` : ""}
      </span>
      {pages > 1 && (
        <nav aria-label="Pagination" className="flex items-center gap-2">
          {page > 1 && (
            <Link href={href(page - 1)} className={buttonClass("secondary", "sm")}>
              <ChevronLeft size={14} /> Previous
            </Link>
          )}
          <span className="tnum px-1 text-label text-muted">
            Page {page} of {pages}
          </span>
          {page < pages && (
            <Link href={href(page + 1)} className={buttonClass("secondary", "sm")}>
              Next <ChevronRight size={14} />
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
