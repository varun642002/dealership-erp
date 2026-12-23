import Link from "next/link";
import { buttonClass } from "@/components/ui";

export function Pagination({
  basePath,
  params,
  page,
  pageSize,
  total,
}: {
  basePath: string;
  params: Record<string, string | undefined>;
  page: number;
  pageSize: number;
  total: number;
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
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 px-4 py-3 text-sm text-stone-600">
      <span>
        {from}-{to} of {total}
      </span>
      {pages > 1 && (
        <div className="flex items-center gap-2">
          {page > 1 && (
            <Link href={href(page - 1)} className={buttonClass("secondary", "sm")}>
              Previous
            </Link>
          )}
          <span className="text-xs text-stone-500">
            Page {page} of {pages}
          </span>
          {page < pages && (
            <Link href={href(page + 1)} className={buttonClass("secondary", "sm")}>
              Next
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
