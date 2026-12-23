import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Avatar } from "@/components/ui";

export type RecordFact = { icon?: React.ReactNode; label: React.ReactNode };

/** Detail-page header: back link, avatar or icon, name, status badges, key facts and action buttons. */
export function RecordHeader({
  backHref,
  backLabel = "Back",
  name,
  avatar,
  icon,
  badges,
  facts = [],
  actions,
}: {
  backHref: string;
  backLabel?: string;
  name: string;
  /** shows initials for this name when no icon is given */
  avatar?: string;
  icon?: React.ReactNode;
  badges?: React.ReactNode;
  facts?: RecordFact[];
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6">
      <Link href={backHref} className="mb-3 inline-flex items-center gap-1 text-small font-medium text-muted transition-colors hover:text-brand-700">
        <ArrowLeft size={14} /> {backLabel}
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-4 rounded-xl border border-line bg-surface p-4 shadow-sm sm:p-5">
        <div className="flex min-w-0 items-center gap-4">
          {icon ? (
            <span className="flex size-12 shrink-0 items-center justify-center rounded-[14px] bg-brand-50 text-brand-700 ring-1 ring-brand-100 [&_svg]:size-6">{icon}</span>
          ) : (
            <Avatar name={avatar ?? name} size="lg" />
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="text-xl font-semibold tracking-tight text-ink text-balance sm:text-title">{name}</h1>
              {badges}
            </div>
            {facts.length > 0 && (
              <ul className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-body text-muted">
                {facts.map((f, i) => (
                  <li key={i} className="flex items-center gap-1.5 [&_svg]:size-3.5 [&_svg]:text-faint">
                    {f.icon}
                    <span>{f.label}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}
